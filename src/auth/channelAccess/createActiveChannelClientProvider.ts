import { isDeepStrictEqual } from 'node:util'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'

import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { confirmActiveChannel } from './confirmActiveChannel.ts'
import { readActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'
import {
  type ActiveChannelAccessToken,
  refreshActiveChannelAuthorization,
} from './refreshActiveChannelAuthorization.ts'

/** Channel identity, YouTube client and final selection check for a single list request. */
export interface ActiveChannelClient {
  readonly channelId: string
  readonly youtubeClient: youtube_v3.Youtube

  /**
   * Read the store again before returning the page fetched with this client.
   *
   * @returns Success without a value if the channel is still selected, or a failure if it changed or cannot be read.
   * @throws The request's abort reason if canceled.
   */
  readonly confirmStillActive: () => Promise<Result<void>>
}

/**
 * Prepare a client for the channel currently selected in the store.
 *
 * @param signal - Cancels preparation and the final selection check.
 * @returns The channel ID, client and selection check, or a store or authorization failure.
 * @throws The abort reason if the request is canceled.
 */
export type GetActiveChannelClient = (signal: AbortSignal) => Promise<Result<ActiveChannelClient>>

/**
 * Create a provider that shares cached authorization across list requests in this server process.
 * Each request reads the store, refreshes the access token when needed and can recheck the selection before responding.
 *
 * @returns A function that prepares a YouTube client and selection check for each request.
 */
export const createActiveChannelClientProvider = (): GetActiveChannelClient => {
  const store = resolveAuthStore()
  let cached: ActiveChannelAccessToken | undefined
  let latestRefresh: symbol | undefined

  return async (signal) => {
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

    let token = cached
    if (
      !token ||
      token.expiresAt === null ||
      token.expiresAt <= Date.now() ||
      !isDeepStrictEqual(token.authorization, active.data)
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
