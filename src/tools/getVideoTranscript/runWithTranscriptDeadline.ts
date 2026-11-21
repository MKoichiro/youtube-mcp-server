import { addAbortListener } from 'node:events'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'

const TRANSCRIPT_TIMEOUT_MS = 50_000

/**
 * 1 回の字幕要求に共通の期限を設け，結果が確定するまで待つ．
 *
 * @remarks
 * run には，取得を中止する signal と，同期処理が自分で期限を検査する checkDeadline を渡す．
 * checkDeadline は単調時計で経過を確認するため，タイマーの通知前でも期限に達していれば処理を止める．
 * run が中止後も保留中なら，その完了を待たずに応答側の待機を終える．
 *
 * @param requestSignal - MCP クライアントからの中止を伝えるシグナル．
 * @param run - 字幕の初回取得または続きのページを作る処理．
 * @returns 期限内に確定した処理結果，または字幕要求全体の期限を示す失敗結果．
 * @throws クライアントが中止した場合は元の理由．処理が投げた想定外の例外もそのまま伝える．
 */
export const runWithTranscriptDeadline = async <T>(
  requestSignal: AbortSignal,
  run: (signal: AbortSignal, checkDeadline: () => void) => Result<T> | Promise<Result<T>>,
): Promise<Result<T>> => {
  requestSignal.throwIfAborted()

  const expiresAt = performance.now() + TRANSCRIPT_TIMEOUT_MS
  const deadline = new AbortController()
  const signal = AbortSignal.any([requestSignal, deadline.signal])
  const expire = (): void =>
    deadline.abort(new DOMException('Transcript deadline exceeded.', 'TimeoutError'))

  const checkDeadline = (): void => {
    requestSignal.throwIfAborted()
    if (!deadline.signal.aborted && performance.now() >= expiresAt) {
      expire()
    }
    deadline.signal.throwIfAborted()
  }

  const onTimer = (): void => {
    const remainingMs = expiresAt - performance.now()
    if (remainingMs <= 0) {
      expire()
      return
    }
    // タイマーが少し早く通知された場合は，元の期限までの残り時間だけ待つ．
    timer = setTimeout(onTimer, Math.ceil(remainingMs)).unref()
  }
  let timer = setTimeout(onTimer, TRANSCRIPT_TIMEOUT_MS).unref()
  let listener: Disposable | undefined
  const interrupted = new Promise<void>((resolve) => {
    listener = addAbortListener(signal, () => resolve())
  })
  try {
    checkDeadline()
    const result = run(signal, checkDeadline)
    await Promise.race([result, interrupted])
    // 中止で待機を終えた場合はここで抜ける．通過した場合，result はすでに確定している．
    checkDeadline()
    return result
  } catch (cause) {
    requestSignal.throwIfAborted()
    if (deadline.signal.aborted && cause === deadline.signal.reason) {
      return failure(EN.TRANSCRIPT_TIMEOUT, { params: { timeoutMs: TRANSCRIPT_TIMEOUT_MS } })
    }
    throw cause
  } finally {
    listener?.[Symbol.dispose]()
    clearTimeout(timer)
  }
}
