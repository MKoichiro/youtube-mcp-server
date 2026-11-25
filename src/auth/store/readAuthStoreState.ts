import { type Result, success } from '#src/result/index'

import type { ReadAuthStoreRecord } from './authStore.ts'
import type { AuthStoreState } from './authStoreState.ts'
import { decodeAuthStoreState } from './authStoreStateCodec.ts'

/**
 * Google 連携情報を使う時点で保管庫を読み，保存済みのチャンネルの連携状態を復元する．
 *
 * @param readRecord - 実行環境の保管庫から記録を読み出す関数．呼び出すたびに最新の記録を取得する．
 * @returns 記録があれば検証済みの連携状態，未作成なら成功値 `null`．
 * 保管庫へのアクセス失敗と，記録の JSON 構文・保存形式の不正は，検出元の失敗結果をそのまま返す．
 */
export const readAuthStoreState = async (
  readRecord: ReadAuthStoreRecord,
): Promise<Result<AuthStoreState | null>> => {
  const record = await readRecord()
  if (!record.ok) {
    return record
  }
  if (record.data === null) {
    return success(null)
  }
  return decodeAuthStoreState(record.data)
}
