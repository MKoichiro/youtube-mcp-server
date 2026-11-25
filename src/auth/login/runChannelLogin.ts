import { randomBytes } from 'node:crypto'

import type { AuthStore } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'

import { startLoginCallbackListener } from './callback/startLoginCallbackListener.ts'
import { completeChannelLogin } from './completeChannelLogin.ts'
import { createGoogleLoginRequest } from './createGoogleLoginRequest.ts'
import type { LoginChannel } from './parseLoginChannel.ts'
import { resolveLoginClientConfig } from './resolveLoginClientConfig.ts'

export interface ChannelLoginOptions {
  /** 初回連携用のデスクトップアプリ設定 JSON のパス．設定済みなら省略する． */
  readonly clientFilePath?: string
  /** 同意 URL を端末に同期表示する．表示に失敗した場合は例外で知らせる． */
  readonly showAuthorizationUrl: (url: string) => undefined
  /** 利用者が端末でログインを中断したことを伝えるシグナル． */
  readonly signal: AbortSignal
}

/**
 * 端末からの Google 連携を 1 回実行し，ブラウザーで同意したチャンネルを登録する．
 *
 * @param store - この環境の保管庫．同意前に初期状態を読み，登録の保存時に排他更新する．
 * @param options - 初回連携用の設定ファイル，端末に同意 URL を表示する関数，操作中断シグナル．
 * @returns 登録したチャンネルの ID と今回取得した表示名，またはログインを終了させた AppError．
 */
export const runChannelLogin = async (
  store: AuthStore,
  options: ChannelLoginOptions,
): Promise<Result<LoginChannel>> => {
  const { clientFilePath, showAuthorizationUrl, signal } = options
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }

  const initial = await readAuthStoreState(store.readRecord)
  if (!initial.ok) {
    return initial
  }
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  const config = await resolveLoginClientConfig(initial.data, clientFilePath)
  if (!config.ok) {
    return config
  }

  let state: string
  try {
    state = randomBytes(32).toString('base64url')
  } catch {
    return failure(EN.AUTH_LOGIN_REQUEST_FAILED)
  }
  const started = await startLoginCallbackListener(state, signal)
  if (!started.ok) {
    return started
  }
  await using listener = started.data

  // 同意 URL の準備中に待受が終了したら，その URL を端末へ表示しない．
  const request = await Promise.race([
    createGoogleLoginRequest(config.data, listener.redirectUri, state, signal),
    listener.result.then((early) => (early.ok ? null : early)),
  ])
  if (request === null) {
    return failure(EN.AUTH_CALLBACK_INVALID, { params: { reason: 'early-callback' } })
  }
  if (!request.ok) {
    return request
  }
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  try {
    showAuthorizationUrl(request.data.authorizationUrl)
  } catch {
    return failure(EN.AUTH_LOGIN_URL_DISPLAY_FAILED)
  }

  const callback = await listener.result
  if (!callback.ok) {
    return callback
  }
  return await completeChannelLogin(
    store.withWriteLock,
    {
      initialState: initial.data,
      clientConfig: config.data,
      request: request.data,
      code: callback.data,
    },
    signal,
  )
}
