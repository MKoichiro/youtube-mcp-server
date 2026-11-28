import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { requireSelectableChannelState } from './requireSelectableChannelState.ts'

/**
 * Switch to the chosen channel after verifying that it is still registered.
 *
 * @param withWriteLock - Serializes the update in this environment's store.
 * @param channelId - ID selected from the displayed choices.
 * @param signal - Checked again inside the lock before deciding what to save.
 * @returns Success without a value if selected or already active, or a cancellation, selection or store failure.
 */
export const saveActiveChannel = async (
  withWriteLock: WithAuthStoreWriteLock,
  channelId: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }

  return updateAuthStoreState(withWriteLock, (current) => {
    if (signal.aborted) {
      return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
    }
    const state = requireSelectableChannelState(current)
    if (!state.ok) {
      return state
    }
    if (state.data.activeChannelId === channelId) {
      return success('unchanged')
    }
    if (!state.data.channels.some((channel) => channel.channelId === channelId)) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    return success({ ...state.data, activeChannelId: channelId })
  })
}
