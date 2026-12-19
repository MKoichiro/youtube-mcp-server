import { isDeepStrictEqual } from 'node:util'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'

import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { type ActiveChannelOperation, hasYoutubeAccessForOperation } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { confirmActiveChannel } from './confirmActiveChannel.ts'
import { readActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'
import {
  type ActiveChannelAccessToken,
  refreshActiveChannelAuthorization,
} from './refreshActiveChannelAuthorization.ts'

/** Channel identity, authorized YouTube client and selection check for one request. */
export interface ActiveChannelClient {
  readonly channelId: string
  readonly youtubeClient: youtube_v3.Youtube

  /**
   * Read the store again to verify that this channel is still selected.
   *
   * @returns Success without a value if the channel is still selected, or a failure if it changed or cannot be read.
   * @throws The request's abort reason if canceled.
   */
  readonly confirmStillActive: () => Promise<Result<void>>
}

/**
 * Prepare a client for the requested operation on the currently selected channel.
 *
 * @param operation - Ordinary reads accept either grant. Comment reads and writes require read-write access.
 * @param signal - Cancels preparation and the selection check.
 * @param expectedActiveChannelId - Channel required for a comment write. Omit to accept the current selection.
 * @returns The channel ID, authorized client and selection check, or a store, channel mismatch or authorization failure.
 * @throws The abort reason if the request is canceled.
 */
export type GetActiveChannelClient = (
  operation: ActiveChannelOperation,
  signal: AbortSignal,
  expectedActiveChannelId?: string,
) => Promise<Result<ActiveChannelClient>>

/**
 * Create a provider that shares cached authorization across requests in this server process.
 * When a cached grant is insufficient for the operation, refresh it once to check for newly granted access.
 *
 * @param store - Platform store or resolution failure shared with the channel listing. If omitted,
 * resolves the store for the current environment when creating the provider.
 * @returns A function that prepares a YouTube client and selection check for each request.
 */
export const createActiveChannelClientProvider = (
  store = resolveAuthStore(),
): GetActiveChannelClient => {
  let cached: ActiveChannelAccessToken | undefined
  let latestRefresh: symbol | undefined

  return async (operation, signal, expectedActiveChannelId) => {
    signal.throwIfAborted()
    if (!store.ok) {
      return store
    }

    const active = await readActiveChannelAuthorization(store.data.readRecord)
    if (!active.ok) {
      cached = undefined
      latestRefresh = undefined
      signal.throwIfAborted()
      return active
    }
    signal.throwIfAborted()

    if (
      expectedActiveChannelId !== undefined &&
      active.data.channelId !== expectedActiveChannelId
    ) {
      return failure(EN.AUTH_EXPECTED_CHANNEL_MISMATCH)
    }

    let token = cached
    if (
      !token ||
      token.expiresAt === null ||
      token.expiresAt <= Date.now() ||
      !isDeepStrictEqual(token.authorization, active.data) ||
      !hasYoutubeAccessForOperation(operation, token.access)
    ) {
      cached = undefined
      // An older request must not overwrite a newer refresh or restore a cache cleared after a failed read.
      const attempt = Symbol()
      latestRefresh = attempt
      const refreshed = await refreshActiveChannelAuthorization(
        store.data.withWriteLock,
        active.data,
        signal,
      )
      signal.throwIfAborted()
      if (!refreshed.ok) {
        return refreshed
      }
      token = refreshed.data
      if (token.expiresAt !== null) {
        // The token can expire between validating the response and releasing the store lock.
        if (token.expiresAt <= Date.now()) {
          return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
        }
        if (latestRefresh === attempt) {
          cached = token
        }
      }
    }

    if (!hasYoutubeAccessForOperation(operation, token.access)) {
      return failure(
        operation === 'readComments'
          ? EN.AUTH_COMMENT_READ_SCOPE_NOT_GRANTED
          : EN.AUTH_WRITE_SCOPE_NOT_GRANTED,
      )
    }

    const auth = new OAuth2Client({
      credentials: { access_token: token.accessToken },
      useAuthRequestParameters: false,
    })
    const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
    const channelId = token.authorization.channelId
    return success({
      channelId,
      youtubeClient,
      confirmStillActive: () => confirmActiveChannel(store.data.readRecord, channelId, signal),
    })
  }
}
