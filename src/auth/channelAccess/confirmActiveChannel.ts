import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { readActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'

/**
 * 一覧ページを返す直前に，取得に使ったチャンネルが今も選択されているかを確認する．
 *
 * @param readRecord - 今回の一覧要求の認可を読み出した保管庫の読み取り関数．
 * @param expectedChannelId - 一覧ページの取得に使った OAuth クライアントのチャンネル ID．
 * @param signal - 一覧要求の中止を保管庫の読み取り前後に確認するためのシグナル．
 * @returns 同じチャンネルなら値を持たない成功結果，別のチャンネルなら 3210 の失敗結果．
 * 選択中の認可を読み出せない場合は，保管庫や連携状態に応じた失敗結果をそのまま返す．
 * @throws 要求が中止された場合は，その中止理由で Promise が拒否される．
 */
export const confirmActiveChannel = async (
  readRecord: ReadAuthStoreRecord,
  expectedChannelId: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  signal.throwIfAborted()
  const active = await readActiveChannelAuthorization(readRecord)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }
  if (active.data.channelId !== expectedChannelId) {
    return failure(EN.AUTH_REGISTRATION_CHANGED)
  }
  return success(undefined)
}
