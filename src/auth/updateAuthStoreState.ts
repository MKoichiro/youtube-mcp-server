import { type Result, success } from '#src/result/index'

import type { WithAuthStoreWriteLock } from './authStore.ts'
import type { AuthStoreState } from './authStoreState.ts'
import { encodeAuthStoreState } from './authStoreStateCodec.ts'
import { readAuthStoreState } from './readAuthStoreState.ts'

/**
 * Google 連携状態を排他区間内で読み直し，変更後の状態を検証して保存する．
 *
 * @param withWriteLock - 同じ OS ユーザーの保管庫に対する排他処理．
 * @param change - 最新状態から次の状態を決める同期関数．未作成時は `null` を受け取る．
 * 保存が不要なら成功値 `'unchanged'`，更新条件を満たさなければその操作の失敗結果を返す．
 * @returns 保存または変更不要なら成功．読み出し，変更判断，検証，保存での失敗は元の失敗結果を返す．
 */
export const updateAuthStoreState = (
  withWriteLock: WithAuthStoreWriteLock,
  change: (current: AuthStoreState | null) => Result<AuthStoreState | 'unchanged'>,
): Promise<Result<void>> =>
  withWriteLock(async (readRecord, writeRecord) => {
    const current = await readAuthStoreState(readRecord)
    if (!current.ok) {
      return current
    }

    const next = change(current.data)
    if (!next.ok) {
      return next
    }
    if (next.data === 'unchanged') {
      return success(undefined)
    }

    const encoded = encodeAuthStoreState(next.data)
    if (!encoded.ok) {
      return encoded
    }
    return writeRecord(encoded.data)
  })
