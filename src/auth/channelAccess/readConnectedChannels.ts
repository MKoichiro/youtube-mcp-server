import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** Channel IDs in registration order and the selection from the same store read. */
export interface ConnectedChannels {
  readonly channelIds: readonly string[]
  readonly activeChannelId: string | null
}

/**
 * Reads the latest channel registrations from the configured store.
 *
 * @returns A promise resolving to the IDs and selection, or a store, decoding or revocation
 * failure. An empty list has a null selection.
 */
export type ReadConnectedChannels = () => Promise<Result<ConnectedChannels>>

/**
 * Reads the registered channel IDs without exposing stored names or credentials.
 *
 * @param readRecord - Reads the authorization record for the current OS account.
 * @returns A promise resolving to the IDs and selection, or a store, decoding or revocation
 * failure. A missing record or no registrations yields an empty list and a null selection.
 */
export const readConnectedChannels = async (
  readRecord: ReadAuthStoreRecord,
): Promise<Result<ConnectedChannels>> => {
  const record = await readAuthStoreState(readRecord)
  if (!record.ok) {
    return record
  }

  const state = record.data
  if (state === null) {
    return success({ channelIds: [], activeChannelId: null })
  }
  if (state.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }

  return success({
    channelIds: state.channels.map(({ channelId }) => channelId),
    activeChannelId: state.activeChannelId,
  })
}
