import { type Result, success } from '#src/result/index'

import type { ReadAuthStoreRecord } from './authStore.ts'
import type { AuthStoreState } from './authStoreState.ts'
import { decodeAuthStoreState } from './authStoreStateCodec.ts'

/**
 * Read the latest record and restore the Google authorization state.
 *
 * @param readRecord - Fetches the current record from this environment's store.
 * @returns Validated state, `null` for an accessible store without a record, or the original read or decoding failure.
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
