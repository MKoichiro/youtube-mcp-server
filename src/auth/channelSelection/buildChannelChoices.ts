import type { AuthStoreState } from '#src/auth/store/authStoreState'

/** Ready store state, including an empty channel list. */
type ReadyAuthStoreState = Extract<AuthStoreState, { status: 'ready' }>

/** One registered channel displayed by `auth use`. */
export interface ChannelChoice {
  readonly channelId: string
  /** Channel name at registration, or `null` if unavailable. */
  readonly displayName: string | null
  /** Whether this channel is currently selected. */
  readonly isActive: boolean
}

/**
 * Build the terminal's choices in registration order.
 *
 * @param state - Validated ready state from the store.
 * @returns Each channel's ID, display name and selection status, or an empty array for an empty store.
 */
export const buildChannelChoices = (state: ReadyAuthStoreState): readonly ChannelChoice[] =>
  state.channels.map(({ channelId, displayName }) => ({
    channelId,
    displayName,
    isActive: channelId === state.activeChannelId,
  }))
