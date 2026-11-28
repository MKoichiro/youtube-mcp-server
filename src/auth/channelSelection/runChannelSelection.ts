import type { AuthStore } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'

import { buildChannelChoices, type ChannelChoice } from './buildChannelChoices.ts'
import { requireSelectableChannelState } from './requireSelectableChannelState.ts'
import { saveActiveChannel } from './saveActiveChannel.ts'

export interface ChannelSelectionOptions {
  /**
   * Prompt the user to select a registered channel.
   *
   * @param choices - Registered channels in display order.
   * @param signal - Stops the terminal prompt when aborted.
   * @returns The selected ID, or error 3230 if canceled.
   */
  readonly chooseChannel: (
    choices: readonly ChannelChoice[],
    signal: AbortSignal,
  ) => Promise<Result<string>>
  /** Carries cancellation from the terminal prompt through the store update. */
  readonly signal: AbortSignal
}

/**
 * Prompt for a registered channel and save the selection in this environment.
 *
 * @param store - Reads the choices and locks the store when saving the selected channel.
 * @param options - Terminal prompt and cancellation signal.
 * @returns The saved channel ID, or a read, selection or write failure.
 * @throws A RangeError if the prompt returns an ID outside the displayed choices.
 */
export const runChannelSelection = async (
  store: AuthStore,
  options: ChannelSelectionOptions,
): Promise<Result<string>> => {
  const { chooseChannel, signal } = options
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }

  const record = await readAuthStoreState(store.readRecord)
  if (!record.ok) {
    return record
  }
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }
  const state = requireSelectableChannelState(record.data)
  if (!state.ok) {
    return state
  }

  const selected = await chooseChannel(buildChannelChoices(state.data), signal)
  if (!selected.ok) {
    return selected
  }
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }
  if (!state.data.channels.some(({ channelId }) => channelId === selected.data)) {
    throw new RangeError('Expected the selected channel ID to be one of the displayed choices.')
  }

  const saved = await saveActiveChannel(store.withWriteLock, selected.data, signal)
  return saved.ok ? selected : saved
}
