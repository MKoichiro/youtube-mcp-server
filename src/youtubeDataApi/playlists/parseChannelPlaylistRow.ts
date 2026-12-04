import { z } from 'zod'

import { PLAYLIST_ID_REGEX } from '#src/playlistId'

/**
 * Reads only the visibility needed to decide whether a playlist may be returned.
 *
 * @example
 * ```ts
 * playlistVisibilitySchema.parse({ status: { privacyStatus: 'unlisted' } })
 * ```
 */
const playlistVisibilitySchema = z.object({
  status: z.object({ privacyStatus: z.enum(['public', 'unlisted', 'private']) }),
})

/**
 * Projects the three display fields of a playlist whose visibility is already verified.
 * Missing or malformed values become null independently.
 *
 * @example
 * ```ts
 * publicPlaylistSchema.parse({ id: 'PLstudy', contentDetails: { itemCount: 0 } })
 * // { playlistId: 'PLstudy', title: null, itemCount: 0 }
 * ```
 */
const publicPlaylistSchema = z
  .object({
    id: z.string().regex(PLAYLIST_ID_REGEX).nullable().catch(null),
    snippet: z.object({ title: z.string() }).nullable().catch(null),
    contentDetails: z.object({ itemCount: z.int().nonnegative() }).nullable().catch(null),
  })
  .transform(({ id, snippet, contentDetails }) => ({
    playlistId: id,
    title: snippet?.title ?? null,
    itemCount: contentDetails?.itemCount ?? null,
  }))

/**
 * Display fields of one verified public playlist in a channel listing.
 *
 * @useDeclaredType
 */
export type PublicChannelPlaylist = z.output<typeof publicPlaylistSchema>

/** Visibility decision for one row, with display fields only for a public playlist. */
export type ChannelPlaylistRow =
  | { readonly kind: 'public'; readonly playlist: PublicChannelPlaylist }
  | { readonly kind: 'excluded' }
  | { readonly kind: 'unknownPrivacy' }

/**
 * Classifies one item from playlists.list before reading its display fields.
 *
 * @param value - One unvalidated item from the channel's playlist listing.
 * @returns A public playlist, an exclusion for an unlisted or private playlist, or an unknown
 * visibility that requires the page parser to reject the whole page.
 */
export const parseChannelPlaylistRow = (value: unknown): ChannelPlaylistRow => {
  const visibility = playlistVisibilitySchema.safeParse(value)
  if (!visibility.success) {
    return { kind: 'unknownPrivacy' }
  }
  if (visibility.data.status.privacyStatus !== 'public') {
    return { kind: 'excluded' }
  }
  return { kind: 'public', playlist: publicPlaylistSchema.parse(value) }
}
