import { failure as createFailure, type Result as GenericResult } from '../../lib/result/index.ts'
import { createAppError, type AppErrorOptions } from '../../lib/result/createAppError.ts'
import { errorConfigs, type ErrorName } from './errorConfigs.ts'

export { success } from '../../lib/result/index.ts'
export { errorNames } from './errorConfigs.ts'
export type { ErrorName } from './errorConfigs.ts'
export type { AppErrorOptions } from '../../lib/result/createAppError.ts'
export type { MessageParams } from '../../lib/message.ts'

/**
 * このアプリで共有するエラークラス．
 *
 * @remarks
 * モジュールの読み込み時に一度だけ生成する．
 * 各処理はこのクラスを import するため，instanceof AppError も一貫して使える．
 */
export const AppError = createAppError(errorConfigs)

/**
 * このアプリのエラーインスタンスの型．
 *
 * @remarks
 * const AppError は実行時のクラス，type AppError はそのインスタンスの型を表す．
 * TypeScript では値と型を同じ名前で公開できるため，
 * new AppError(...) と error: AppError の両方を従来どおり記述できる．
 */
export type AppError = InstanceType<typeof AppError>

/** 失敗時にこのアプリの AppError を持つ結果． */
export type Result<T> = GenericResult<T, AppError>

/**
 * アプリの失敗名から AppError を作り，失敗結果として返す．
 *
 * @remarks
 * 基盤側の failure は既存のエラーを包むだけだが，
 * アプリ側では失敗名から生成する形を公開する．
 *
 * stack は failure を呼んだ場所から始める．
 * エラーのコンストラクターと，この補助関数自身のフレームは除く．
 *
 * @param name - このアプリで定義した失敗名．
 * @param options - メッセージの変数と元の原因．
 * @returns 新しい AppError を保持する失敗結果．
 * @throws AppError の生成やスタックの取得で発生した例外をそのまま伝える．
 */
export const failure = (
  name: ErrorName,
  options: AppErrorOptions = {},
): { readonly ok: false; readonly error: AppError } => {
  const error = new AppError(name, options)

  Error.captureStackTrace(error, failure)

  return createFailure(error)
}
