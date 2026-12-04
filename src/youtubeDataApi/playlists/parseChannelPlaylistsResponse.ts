import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

import { parseChannelPlaylistRow, type PublicChannelPlaylist } from './parseChannelPlaylistRow.ts'

/**
 * Reads the rows before checking the next token so that an unverified row gets the privacy message.
 *
 * @example
 * ```ts
 * channelPlaylistsEnvelopeSchema.parse({ items: [], nextPageToken: 'page-2' })
 * ```
 */
const channelPlaylistsEnvelopeSchema = z.object({
  items: z.array(z.unknown()),
  nextPageToken: z.unknown().optional(),
})

/**
 * Accepts a nonempty continuation token, or null or omission on the last page.
 *
 * @example
 * ```ts
 * nextPageTokenSchema.parse('page-2')
 * ```
 */
const nextPageTokenSchema = z.string().min(1).nullish()

/** Public playlists in YouTube order and the YouTube token for the next page, if any. */
export interface ChannelPlaylistsApiPage {
  readonly playlists: readonly PublicChannelPlaylist[]
  readonly nextPageToken: string | null
}

/**
 * Reads one page of playlists for a public channel lookup.
 *
 * @param data - Unvalidated response body from playlists.list filtered by channel ID.
 * @returns The public playlists and next token, or error 3006 without a page if the response is
 * malformed or any row's visibility cannot be verified.
 */
export const parseChannelPlaylistsResponse = (data: unknown): Result<ChannelPlaylistsApiPage> => {
  const page = channelPlaylistsEnvelopeSchema.safeParse(data)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(page.error) },
    })
  }

  const playlists: PublicChannelPlaylist[] = []
  for (const item of page.data.items) {
    const row = parseChannelPlaylistRow(item)
    if (row.kind === 'unknownPrivacy') {
      return failure(EN.YOUTUBE_RESPONSE_INVALID, {
        params: { reason: 'unverified-playlist-privacy' },
      })
    }
    if (row.kind === 'public') {
      playlists.push(row.playlist)
    }
  }

  const token = nextPageTokenSchema.safeParse(page.data.nextPageToken)
  if (!token.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(token.error, ['nextPageToken']) },
    })
  }
  return success({ playlists, nextPageToken: token.data ?? null })
}
