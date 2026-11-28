import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { readActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'

/**
 * Check the selected channel again before returning a page fetched with its credentials.
 *
 * @param readRecord - Reader used to load the authorization for this request.
 * @param expectedChannelId - Channel ID associated with the client that fetched the page.
 * @param signal - Checked before and after the store read.
 * @returns Success without a value for the same channel, error 3210 for a different channel, or a store or selection failure.
 * @throws The abort reason if the request is canceled.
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
