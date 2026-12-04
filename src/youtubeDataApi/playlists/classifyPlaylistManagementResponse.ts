import { z } from 'zod'

import type { YoutubeApiTransportResult } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import type { PlaylistTextFields, PlaylistUpdateText } from './buildPlaylistUpdateText.ts'
import { matchesPlaylistUpdateText } from './matchesPlaylistUpdateText.ts'

/** The resource sent to playlists.update, including values preserved from the original playlist. */
export interface PlaylistUpdateBody {
  readonly id: string
  readonly snippet: Readonly<PlaylistUpdateText['snippet']>
  readonly localizations?: NonNullable<PlaylistUpdateText['localizations']>
  readonly status?: {
    readonly privacyStatus: 'private' | 'unlisted' | 'public'
    readonly podcastStatus?: 'enabled' | 'disabled' | 'unspecified'
  }
}

/** Evidence for the dispatched method. Update edits identify an explicitly cleared description. */
export type PlaylistManagementOperation =
  | { readonly method: 'playlistItems.delete' | 'playlists.delete' }
  | {
      readonly method: 'playlists.update'
      readonly body: PlaylistUpdateBody
      readonly edits?: PlaylistTextFields
    }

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
 * Reads the playlist ID and the status part for comparison with the submitted resource.
 *
 * @example
 * ```ts
 * updatedPlaylistSchema.parse({ id: 'PLstudy', status: { privacyStatus: 'private' } })
 * ```
 */
const updatedPlaylistSchema = z.object({
  id: z.string(),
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
 * Checks the ID, text in every language, and any submitted status.
 *
 * @param sent - Resource body passed to the SDK.
 * @param body - Parsed JSON from the update response.
 * @param edits - Requested text edits. Without these, an empty description must remain present.
 * @returns True when the response confirms the submitted values.
 */
const matchesPlaylistUpdate = (
  sent: PlaylistUpdateBody,
  body: unknown,
  edits?: PlaylistTextFields,
): boolean => {
  const parsed = updatedPlaylistSchema.safeParse(body)
  if (
    !parsed.success ||
    parsed.data.id !== sent.id ||
    !matchesPlaylistUpdateText(sent, body, edits)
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
    matchesPlaylistUpdate(operation.body, response.body, operation.edits)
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
