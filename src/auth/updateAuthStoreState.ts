import { type Result, success } from '#lib/result/index'

import type { AuthStoreState } from './authStoreState.ts'
import { encodeAuthStoreState } from './authStoreStateCodec.ts'
import {
  type AuthStoreAccessError,
  type ReadAuthStoreRecord,
  readAuthStoreState,
} from './readAuthStoreState.ts'

/** 検証済みの連携記録の JSON を保管庫に保存する関数． */
export type WriteAuthStoreRecord = (text: string) => Promise<Result<void, AuthStoreAccessError>>

/**
 * 同じ保管庫を使う全プロセスの更新を直列化する，OS 別の排他処理．
 * ロック取得後に操作を 1 回呼び，保存の完了または失敗まで待ち，例外時にもロックを解放する．
 * `writeRecord` は検証済みの平文 JSON を暗号化保管し，読み手には置換前か置換後の完全な記録だけを見せる．
 */
export type WithAuthStoreWriteLock = <E extends string>(
  operation: (
    readRecord: ReadAuthStoreRecord,
    writeRecord: WriteAuthStoreRecord,
  ) => Promise<Result<void, E>>,
) => Promise<Result<void, AuthStoreAccessError | E>>

/** 連携状態の読み書きで生じる，保管庫へのアクセス，JSON 構文，保存形式のエラー． */
export type StoreError = AuthStoreAccessError | 'invalid-json' | 'invalid-state'

/**
 * Google 連携状態を排他区間内で読み直し，変更後の状態を検証して保存する．
 *
 * @param withWriteLock - 同じ OS ユーザーの保管庫に対する排他処理．
 * @param change - 最新状態から次の状態を決める同期関数．未作成時は `null` を受け取る．
 * 保存が不要なら成功値 `'unchanged'`，更新条件を満たさなければその操作の失敗理由を返す．
 * @returns 保存または変更不要なら成功．読み出し，変更判断，検証，保存での失敗は元の理由を返す．
 */
export const updateAuthStoreState = <E extends string>(
  withWriteLock: WithAuthStoreWriteLock,
  change: (current: AuthStoreState | null) => Result<AuthStoreState | 'unchanged', E>,
): Promise<Result<void, StoreError | E>> =>
  withWriteLock<StoreError | E>(async (readRecord, writeRecord) => {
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
