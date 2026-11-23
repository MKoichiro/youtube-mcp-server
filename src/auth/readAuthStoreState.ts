import { type Result, success } from '#lib/result/index'

import type { AuthStoreState } from './authStoreState.ts'
import { decodeAuthStoreState } from './authStoreStateCodec.ts'

/** Google 連携情報の保管庫がロック中か，保管庫へのアクセスに失敗したことを示す． */
export type AuthStoreAccessError = 'locked' | 'unavailable'

/**
 * 利用者の OS アカウントにひも付いた暗号化保管庫から，Google 連携情報の記録を 1 件読み出す関数．
 * 成功値は復号済みの JSON 文字列．保管庫にアクセスでき，対象の記録が存在しない場合だけ成功値を `null` とする．
 */
export type ReadAuthStoreRecord = () => Promise<Result<string | null, AuthStoreAccessError>>

/**
 * Google 連携情報を使う時点で保管庫を読み，保存済みのチャンネルの連携状態を復元する．
 *
 * @param readRecord - 実行環境の保管庫から記録を読み出す関数．呼び出すたびに最新の記録を取得する．
 * @returns 記録があれば検証済みの連携状態，未作成なら成功値 `null`．
 * 保管庫へのアクセス失敗と，記録の JSON 構文・保存形式の不正は，それぞれの失敗理由で返す．
 */
export const readAuthStoreState = async (
  readRecord: ReadAuthStoreRecord,
): Promise<
  Result<AuthStoreState | null, AuthStoreAccessError | 'invalid-json' | 'invalid-state'>
> => {
  const record = await readRecord()
  if (!record.ok) {
    return record
  }
  if (record.data === null) {
    return success(null)
  }
  return decodeAuthStoreState(record.data)
}
