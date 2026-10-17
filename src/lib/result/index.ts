import { AppError } from './appError.ts'
import type { ErrorName } from './errorConfigs.ts'
import type { AppErrorOptions } from './types.ts'

export { errorNames } from './errorConfigs.ts'
export { AppError } from './appError.ts'

/**
 * 成功値を変換・複製せずに保持する結果を作る．
 *
 * @typeParam T - 成功値の型．
 * @param data - 成功値．オブジェクトの場合も同じ参照を保持する．
 * @returns `ok` が `true` で，`data` に指定した値を持つ結果．
 */
export const success = <T>(data: T): { readonly ok: true; readonly data: T } => ({
  ok: true,
  data,
})

/**
 * 指定した失敗分類で `AppError` を生成し，失敗結果として返す．
 *
 * @remarks
 * `failure` を呼び出した位置からのスタックを取得し，
 * `AppError` のコンストラクターと `failure` 自身のフレームを除く．
 * `params` と `cause` はそのまま保持し，原因例外のメッセージやスタックは変更しない．
 * ログ出力は行わない．既存の失敗を伝える場合は，元の `Result` をそのまま返す．
 *
 * @param name - 新しく検出した失敗の分類．
 * @param options - `AppError` に渡す補間用の `params` と原因の `cause`．省略時はどちらも未指定．
 * @returns `ok` が `false` で，`error` に新しい `AppError` を持つ結果．
 * @throws `AppError` の生成やスタックの取得で発生した例外をそのまま伝える．
 *
 * @example
 * ```ts
 * return failure('YOUTUBE_TIMEOUT', { params: { timeoutMs: 10_000 }, cause })
 * ```
 */
export const failure = (
  name: ErrorName,
  options: AppErrorOptions = {},
): { readonly ok: false; readonly error: AppError } => {
  const error = new AppError(name, options)
  Error.captureStackTrace(error, failure)
  return { ok: false, error }
}
