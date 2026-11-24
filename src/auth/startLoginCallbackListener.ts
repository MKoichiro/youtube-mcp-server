import { addAbortListener, once } from 'node:events'
import { createServer, type Server } from 'node:http'

import { failure, type Result, success } from '#lib/result/index'

import { handleLoginCallbackRequest } from './handleLoginCallbackRequest.ts'
import type { LoginCallbackError } from './parseLoginCallback.ts'

const HOST = '127.0.0.1'
const LOGIN_TIMEOUT_MS = 10 * 60_000
const RESPONSE_GRACE_MS = 1_000

/**
 * 認証コードの待受が操作中断，期限切れ，または待受自体の失敗で終了した理由．
 *
 * @inline
 */
type ListenerError = 'login-aborted' | 'login-timeout' | 'callback-listener-failed'

/**
 * 待受を閉じた後に返す認証コード，または同意の応答や待受から判明した失敗理由．
 *
 * @inline
 */
type CallbackResult = Result<string, LoginCallbackError | ListenerError>

export interface LoginCallbackListener extends AsyncDisposable {
  /** Google への同意リクエストと，その後のトークン交換で使う同じ戻り先． */
  readonly redirectUri: string
  /** 待受を閉じた後，最初に確定した認証コードまたは失敗理由を返す． */
  readonly result: Promise<CallbackResult>
}

/** 新しい接続を止め，ブラウザーへの応答を送る猶予の後も残る接続を閉じる． */
const closeListener = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => server.closeAllConnections(), RESPONSE_GRACE_MS).unref()
    server.close(() => {
      clearTimeout(timer)
      resolve()
    })
  })

/**
 * Google の同意画面からの応答を，端末内の空きポートで 1 回待つ．
 *
 * @param expectedState - 同意リクエストに含める，今回のログイン用の state．
 * @param signal - 端末での操作中断を伝えるシグナル．
 * @returns 待受開始後に戻り先と結果待ちを返す．開始できなければ失敗理由を返す．
 * 同意 URL の準備中に処理を抜ける場合も，取得した待受を `await using` で閉じられる．
 */
export const startLoginCallbackListener = async (
  expectedState: string,
  signal: AbortSignal,
): Promise<Result<LoginCallbackListener, ListenerError>> => {
  if (signal.aborted) {
    return failure('login-aborted')
  }

  const lifetime = new AbortController()
  const deadline = AbortSignal.timeout(LOGIN_TIMEOUT_MS)
  const stop = AbortSignal.any([signal, lifetime.signal, deadline])
  const serverFailure = Symbol('callback-listener-failed')
  const stopReason = (): ListenerError => {
    if (stop.reason === serverFailure) {
      return 'callback-listener-failed'
    }
    return deadline.aborted && stop.reason === deadline.reason ? 'login-timeout' : 'login-aborted'
  }

  const server = createServer()
  server.on('error', () => lifetime.abort(serverFailure))
  let redirectUri: URL
  try {
    await once(server.listen(0, HOST), 'listening', { signal: stop })
    stop.throwIfAborted()
    const address = server.address()
    if (address === null || typeof address === 'string') {
      throw new Error('Expected a TCP listening address.')
    }
    redirectUri = new URL(`http://${HOST}:${address.port}/`)
  } catch {
    const reason = stop.aborted ? stopReason() : 'callback-listener-failed'
    await closeListener(server)
    return failure(reason)
  }

  let abortListener: Disposable | undefined
  const result = new Promise<CallbackResult>((resolve) => {
    let settled = false
    const finish = (outcome: CallbackResult): void => {
      if (!settled) {
        settled = true
        resolve(outcome)
      }
    }

    abortListener = addAbortListener(stop, () => finish(failure(stopReason())))
    server.on('request', (request, response) => {
      if (settled) {
        response.writeHead(410, { Connection: 'close' }).end()
        return
      }
      const outcome = handleLoginCallbackRequest(request, response, redirectUri, expectedState)
      if (outcome !== undefined) {
        finish(outcome)
      }
    })
  }).finally(() => {
    abortListener?.[Symbol.dispose]()
    return closeListener(server)
  })

  return success({
    redirectUri: redirectUri.href,
    result,
    async [Symbol.asyncDispose]() {
      lifetime.abort()
      await result
    },
  })
}
