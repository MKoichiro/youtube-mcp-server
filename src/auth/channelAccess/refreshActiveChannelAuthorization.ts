import { isDeepStrictEqual } from 'node:util'

import { requireSelectableChannelState } from '#src/auth/channelSelection/requireSelectableChannelState'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import { encodeAuthStoreState } from '#src/auth/store/authStoreStateCodec'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { refreshGoogleAccessToken } from '#src/auth/tokenRefresh/refreshGoogleAccessToken'
import type { YoutubeAccess } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { ActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'

/** Access token and corresponding stored credentials used to check subsequent list requests. */
export interface ActiveChannelAccessToken {
  readonly authorization: ActiveChannelAuthorization
  readonly accessToken: string
  /** YouTube access verified for this access token. */
  readonly access: YoutubeAccess
  readonly expiresAt: number | null
}

/**
 * Recheck the authorization under the store lock and save any replacement refresh token before releasing it.
 *
 * @param withWriteLock - Serializes changes with login, selection and logout.
 * @param expected - Authorization read at the start of the request.
 * @param signal - Signals cancellation after an in-flight refresh and any required token write finish.
 * @returns The verified access token and updated authorization, or a store, conflict or refresh failure.
 * @throws The abort reason if the request is canceled.
 */
export const refreshActiveChannelAuthorization = async (
  withWriteLock: WithAuthStoreWriteLock,
  expected: ActiveChannelAuthorization,
  signal: AbortSignal,
): Promise<Result<ActiveChannelAccessToken>> => {
  signal.throwIfAborted()
  const result = await withWriteLock<ActiveChannelAccessToken>(async (readRecord, writeRecord) => {
    signal.throwIfAborted()
    const record = await readAuthStoreState(readRecord)
    signal.throwIfAborted()
    if (!record.ok) {
      return record
    }
    const ready = requireSelectableChannelState(record.data)
    if (!ready.ok) {
      return ready
    }

    const state = ready.data
    const { channelId, refreshToken } = expected
    const channel = state.channels.find((entry) => entry.channelId === channelId)
    if (
      state.activeChannelId !== channelId ||
      channel?.refreshToken !== refreshToken ||
      !isDeepStrictEqual(state.clientConfig, expected.clientConfig)
    ) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    const tokens = await refreshGoogleAccessToken(
      state.clientConfig,
      refreshToken,
      signal,
      async (replacement) => {
        if (
          state.channels.some(
            (entry) => entry.channelId !== channelId && entry.refreshToken === replacement,
          )
        ) {
          return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
        }
        const encoded = encodeAuthStoreState({
          ...state,
          channels: state.channels.map((entry) =>
            entry.channelId === channelId ? { ...entry, refreshToken: replacement } : entry,
          ),
        })
        return encoded.ok ? writeRecord(encoded.data) : encoded
      },
    )
    if (!tokens.ok) {
      return tokens
    }

    return success({
      authorization: {
        channelId,
        clientConfig: state.clientConfig,
        refreshToken: tokens.data.refreshToken ?? refreshToken,
      },
      accessToken: tokens.data.accessToken,
      access: tokens.data.access,
      expiresAt: tokens.data.expiresAt,
    })
  })
  signal.throwIfAborted()
  return result
}
