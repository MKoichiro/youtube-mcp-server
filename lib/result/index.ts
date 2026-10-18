/**
 * 成功時の値 T，または失敗時の値 E を保持する結果．
 *
 * @remarks
 * E を AppError に固定しないことで，利用するアプリが失敗の表現を選べる．
 * この型は値を検証せず，例外の送出やログの記録も行わない．
 *
 * readonly は TypeScript 上でプロパティへの代入を制限する．
 * 内部の data・error を複製したり，実行時に凍結したりはしない．
 */
export type Result<T, E> =
  | {
      readonly ok: true
      readonly data: T
    }
  | {
      readonly ok: false
      readonly error: E
    }

/**
 * 受け取った値を成功結果として包む．
 *
 * @param data - 成功時の値．オブジェクトの場合も同じ参照を保持する．
 * @returns ok が true の結果．
 */
export const success = <T>(data: T): { readonly ok: true; readonly data: T } => ({
  ok: true,
  data,
})

/**
 * 受け取った失敗の値を，失敗結果として包む．
 *
 * @remarks
 * エラーの生成は利用側の責務とする．
 * Error 以外の値も扱え，受け取ったエラーの stack も変更しない．
 *
 * @param error - 失敗を表す値．同じ参照を保持する．
 * @returns ok が false の結果．
 */
export const failure = <E>(error: E): { readonly ok: false; readonly error: E } => ({
  ok: false,
  error,
})
