import { z } from 'zod'

import type { YoutubeApiTransportResult } from '#src/youtubeDataApi/sendYoutubeApiRequest'

/** The resource sent to playlists.update, including values preserved from the original playlist. */
export interface PlaylistUpdateBody {
  readonly id: string
  readonly snippet: {
    readonly title: string
    readonly description?: string
    readonly defaultLanguage?: string
  }
  readonly status?: {
    readonly privacyStatus: 'private' | 'unlisted' | 'public'
    readonly podcastStatus?: 'enabled' | 'disabled' | 'unspecified'
  }
}

/** Evidence needed to confirm the dispatched method. Only an update needs its request body. */
export type PlaylistManagementOperation =
  | { readonly method: 'playlistItems.delete' | 'playlists.delete' }
  | { readonly method: 'playlists.update'; readonly body: PlaylistUpdateBody }

/** The rejection body is internal input to the error mapper. */
export type PlaylistManagementOutcome =
  | { readonly kind: 'removed' }
  | { readonly kind: 'deleted' }
  | { readonly kind: 'updated' }
  | {
      readonly kind: 'rejected'
      readonly method: PlaylistManagementOperation['method']
      readonly status: number
      readonly body: unknown
    }
  | { readonly kind: 'unconfirmed'; readonly method: PlaylistManagementOperation['method'] }

/**
 * Reads the playlist ID and snippet. Optional values are compared only when sent.
 *
 * @example
 * ```ts
 * updatedPlaylistSchema.parse({ id: 'PLstudy', snippet: { title: 'Study' } })
 * ```
 */
const updatedPlaylistSchema = z.object({
  id: z.string(),
  snippet: z.object({
    title: z.string(),
    description: z.unknown().optional(),
    defaultLanguage: z.unknown().optional(),
  }),
  status: z.unknown().optional(),
})

/**
 * Reads the status part when the update included it.
 *
 * @example
 * ```ts
 * updatedStatusSchema.parse({ privacyStatus: 'private', podcastStatus: 'disabled' })
 * ```
 */
const updatedStatusSchema = z.object({
  privacyStatus: z.string(),
  podcastStatus: z.unknown().optional(),
})

/**
 * Checks that the returned resource reflects the submitted update.
 *
 * @param sent - Resource body passed to the SDK.
 * @param body - Parsed JSON from the update response.
 * @returns True when the ID and every submitted value match. A cleared description may be absent.
 */
const matchesPlaylistUpdate = (sent: PlaylistUpdateBody, body: unknown): boolean => {
  const parsed = updatedPlaylistSchema.safeParse(body)
  if (
    !parsed.success ||
    parsed.data.id !== sent.id ||
    parsed.data.snippet.title !== sent.snippet.title
  ) {
    return false
  }

  const { description, defaultLanguage } = sent.snippet
  const returned = parsed.data.snippet
  const descriptionMatches =
    description === undefined ||
    description === returned.description ||
    (description === '' && returned.description === undefined)
  if (
    !descriptionMatches ||
    (defaultLanguage !== undefined && defaultLanguage !== returned.defaultLanguage)
  ) {
    return false
  }

  if (sent.status === undefined) {
    return true
  }
  const status = updatedStatusSchema.safeParse(parsed.data.status)
  return (
    status.success &&
    sent.status.privacyStatus === status.data.privacyStatus &&
    (sent.status.podcastStatus === undefined ||
      sent.status.podcastStatus === status.data.podcastStatus)
  )
}

/**
 * Classifies the response to a single playlist update or deletion after dispatch.
 *
 * @param operation - Method sent to YouTube, with the submitted body for an update.
 * @param response - Observation returned by sendYoutubeApiRequest for that call.
 * @returns The confirmed change, an HTTP rejection for error mapping, or an unconfirmed outcome.
 */
export const classifyPlaylistManagementResponse = (
  operation: PlaylistManagementOperation,
  response: YoutubeApiTransportResult,
): PlaylistManagementOutcome => {
  const { method } = operation
  if (response.kind === 'noContent' && method !== 'playlists.update') {
    return method === 'playlistItems.delete' ? { kind: 'removed' } : { kind: 'deleted' }
  }
  if (
    method === 'playlists.update' &&
    response.kind === 'response' &&
    response.status === 200 &&
    matchesPlaylistUpdate(operation.body, response.body)
  ) {
    return { kind: 'updated' }
  }

  if (response.kind !== 'requestError') {
    const { status } = response
    if (status >= 400 && status < 500 && status !== 408) {
      return {
        kind: 'rejected',
        method,
        status,
        body: response.kind === 'response' ? response.body : undefined,
      }
    }
  }
  return { kind: 'unconfirmed', method }
}
