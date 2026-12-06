import { z } from 'zod'

import type { YoutubeApiTransportResult } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import type { PlaylistTextFields, PlaylistUpdateText } from './buildPlaylistUpdateText.ts'
import type { PlaylistItemForMove } from './fetchPlaylistItemForMove.ts'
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

/** Evidence for the dispatched method and for comparing its response with the expected update. */
export type PlaylistManagementOperation =
  | { readonly method: 'playlistItems.delete' | 'playlists.delete' }
  | {
      readonly method: 'playlistItems.update'
      readonly body: PlaylistItemForMove & { readonly snippet: { readonly position: number } }
    }
  | {
      readonly method: 'playlists.update'
      readonly body: PlaylistUpdateBody
      readonly edits?: PlaylistTextFields
      /** Original language before a swap with an existing translation. */
      readonly swappedFromLanguage?: string
    }

/** The rejection body is internal input to the error mapper. */
export type PlaylistManagementOutcome =
  | { readonly kind: 'removed' }
  | { readonly kind: 'deleted' }
  | { readonly kind: 'updated' }
  | { readonly kind: 'moved'; readonly playlistPosition: number }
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
 * Reads the item ID, containing playlist, and zero-based position returned after a move.
 *
 * @example
 * ```ts
 * movedPlaylistItemSchema.parse({ id: 'item-B', snippet: { playlistId: 'PLstudy', position: 1 } })
 * ```
 */
const movedPlaylistItemSchema = z.object({
  id: z.string().min(1),
  snippet: z.object({
    playlistId: z.string().min(1),
    position: z
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER - 1),
  }),
})

/**
 * Checks the ID, text in every language, and any submitted status.
 *
 * @param operation - Submitted update and the information used to compare its text.
 * @param body - Parsed JSON from the update response.
 * @returns True when the response confirms the submitted values.
 */
const matchesPlaylistUpdate = (
  operation: Extract<PlaylistManagementOperation, { method: 'playlists.update' }>,
  body: unknown,
): boolean => {
  const { body: sent, edits, swappedFromLanguage } = operation
  const parsed = updatedPlaylistSchema.safeParse(body)
  if (
    !parsed.success ||
    parsed.data.id !== sent.id ||
    !matchesPlaylistUpdateText(sent, body, edits, swappedFromLanguage)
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
 * Classifies one dispatched update or deletion of a playlist or playlist item.
 *
 * @param operation - Method sent to YouTube, with the submitted body for an update.
 * @param response - Observation returned by sendYoutubeApiRequest for that call.
 * @returns The confirmed change (including the one-based position for a move), an HTTP rejection,
 * or an unconfirmed outcome.
 */
export const classifyPlaylistManagementResponse = (
  operation: PlaylistManagementOperation,
  response: YoutubeApiTransportResult,
): PlaylistManagementOutcome => {
  const { method } = operation
  if (response.kind === 'noContent') {
    if (method === 'playlistItems.delete') {
      return { kind: 'removed' }
    }
    if (method === 'playlists.delete') {
      return { kind: 'deleted' }
    }
    return { kind: 'unconfirmed', method }
  }
  if (response.kind === 'response' && response.status === 200) {
    if (method === 'playlists.update' && matchesPlaylistUpdate(operation, response.body)) {
      return { kind: 'updated' }
    }
    if (method === 'playlistItems.update') {
      const parsed = movedPlaylistItemSchema.safeParse(response.body)
      const sent = operation.body
      if (
        parsed.success &&
        parsed.data.id === sent.id &&
        parsed.data.snippet.playlistId === sent.snippet.playlistId &&
        parsed.data.snippet.position === sent.snippet.position
      ) {
        return { kind: 'moved', playlistPosition: parsed.data.snippet.position + 1 }
      }
    }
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
