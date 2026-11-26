import type { Result } from '#src/result/index'

/**
 * 利用者の OS アカウントにひも付いた保管庫から Google 連携記録を読み出す．
 * @returns 復号済みの JSON 文字列．保管庫にアクセスでき，記録が未作成の場合だけ成功値を `null` とする．
 * 施錠中や読み出し失敗は AppError を返す．
 */
export type ReadAuthStoreRecord = () => Promise<Result<string | null>>

/**
 * 排他ロックの保持中に，検証済みの Google 連携記録を暗号化して保存する．
 * 読み手が取得するのは，置換前か置換後の完全な記録である．
 * @param text - 保存する連携記録の平文 JSON．
 * @returns 保存が完了すれば成功し，失敗時は AppError を返す．
 */
export type WriteAuthStoreRecord = (text: string) => Promise<Result<void>>

/**
 * 同じ保管庫を使うプロセス間で，記録の読み直しから操作の完了までを直列化する．
 *
 * @typeParam T - 操作が成功したときに返す値の型．保存の成否だけを返す操作では `void`．
 * @param operation - ロック取得後に 1 回呼ぶ操作．同じ保管庫の読み出し関数と書き込み関数を渡す．
 * @returns ロックを取得できたら操作の完了を待ち，ロックを解放して操作の結果を返す．取得に失敗したらその失敗結果を返す．
 * @throws 操作が例外を投げた場合もロックを解放し，その例外を伝える．
 */
export type WithAuthStoreWriteLock = <T>(
  operation: (
    readRecord: ReadAuthStoreRecord,
    writeRecord: WriteAuthStoreRecord,
  ) => Promise<Result<T>>,
) => Promise<Result<T>>

/** Windows と WSL の保管庫が提供する，Google 連携記録の読み出しと排他更新の入口． */
export type AuthStore = {
  readonly readRecord: ReadAuthStoreRecord
  readonly withWriteLock: WithAuthStoreWriteLock
}
