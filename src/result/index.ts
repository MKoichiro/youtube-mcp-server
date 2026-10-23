import { failure as createFailure, type Result as GenericResult } from '#lib/result/index'
import { AppError, type AppErrorArgs } from '#src/errors/index'

export { success } from '#lib/result/index'

/** 失敗時にこのアプリの AppError を持つ結果． */
export type Result<T> = GenericResult<T, AppError>

/**
 * アプリの失敗名から AppError を作り，失敗結果として返す．
 *
 * @remarks
 * 基盤側の failure は既存のエラーを包むだけだが，
 * アプリ側では失敗名から生成する形を公開する．
 *
 * AppError と同じ引数型を使い，分類と params の対応を検査する．
 * stack は failure を呼んだ場所から始める．
 * エラーのコンストラクターと，この補助関数自身のフレームは除く．
 *
 * @param args - 失敗名と，その分類に対応するオプション．
 * @returns 新しい AppError を保持する失敗結果．
 * @throws AppError の生成やスタックの取得で発生した例外をそのまま伝える．
 */
export const failure = (
  ...args: AppErrorArgs
): { readonly ok: false; readonly error: AppError } => {
  const error = new AppError(...args)

  Error.captureStackTrace(error, failure)

  return createFailure(error)
}
