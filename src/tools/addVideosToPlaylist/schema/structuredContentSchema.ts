import { z } from 'zod'

import { PLAYLIST_ID_REGEX } from '#src/playlistId'

/**
 * Validates the error details exposed to the client.
 *
 * @example
 * ```json
 * { "code": 3302, "message": "Cannot add videos to this playlist. Check its ID, owner, access, and capacity." }
 * ```
 */
const publicErrorSchema = z.strictObject({ code: z.int(), message: z.string() })

/**
 * Validates the outcome for one video reference, preserving the original input.
 *
 * @example
 * ```json
 * { "input": "01234567890", "status": "added", "playlistItemId": "item-A", "error": null }
 * ```
 */
const resultItemSchema = z.discriminatedUnion('status', [
  z.strictObject({
    input: z.string(),
    status: z.literal('added'),
    playlistItemId: z.string().min(1),
    error: z.null(),
  }),
  z.strictObject({
    input: z.string(),
    status: z.enum(['failed', 'unconfirmed']),
    playlistItemId: z.null(),
    error: publicErrorSchema,
  }),
  z.strictObject({
    input: z.string(),
    status: z.literal('notExecuted'),
    playlistItemId: z.null(),
    error: z.null(),
  }),
])

/**
 * Validates the destination, ordered item results, and reason for stopping a playlist addition.
 *
 * @example
 * ```json
 * {
 *   "playlistId": "PLexample",
 *   "playlistUrl": "https://www.youtube.com/playlist?list=PLexample",
 *   "items": [{ "input": "01234567890", "status": "added", "playlistItemId": "item-A", "error": null }],
 *   "stopReason": null
 * }
 * ```
 *
 * @example
 * ```json
 * {
 *   "playlistId": "PLexample",
 *   "playlistUrl": "https://www.youtube.com/playlist?list=PLexample",
 *   "items": [{ "input": "01234567890", "status": "notExecuted", "playlistItemId": null, "error": null }],
 *   "stopReason": { "code": 3302, "message": "Cannot add videos to this playlist. Check its ID, owner, access, and capacity." }
 * }
 * ```
 */
export const addVideosToPlaylistOutputSchema = z
  .strictObject({
    playlistId: z.string().regex(PLAYLIST_ID_REGEX),
    playlistUrl: z.string().describe('The canonical YouTube URL for playlistId.'),
    items: z
      .array(resultItemSchema)
      .min(1)
      .max(10)
      .describe('One result per input, in input order.'),
    stopReason: publicErrorSchema
      .nullable()
      .describe('The operation-wide error, or null after processing every input without a stop.'),
  })
  .refine(
    ({ playlistId, playlistUrl }) =>
      playlistUrl === `https://www.youtube.com/playlist?list=${playlistId}`,
    { path: ['playlistUrl'], error: 'The playlist URL must match the destination playlist ID.' },
  )
  .refine(
    ({ items, stopReason }) => {
      const firstUnconfirmedOrUnsent = items.findIndex(
        ({ status }) => status === 'unconfirmed' || status === 'notExecuted',
      )
      if (stopReason === null) {
        return firstUnconfirmedOrUnsent === -1
      }

      // A rejection can stop the operation on the final input, leaving no unsent items.
      const index = firstUnconfirmedOrUnsent === -1 ? items.length - 1 : firstUnconfirmedOrUnsent
      if (items.slice(index + 1).some(({ status }) => status !== 'notExecuted')) {
        return false
      }
      const item = items[index]
      return (
        item?.status === 'notExecuted' ||
        (item?.error?.code === stopReason.code && item.error.message === stopReason.message)
      )
    },
    { error: 'The item results must agree with the stop reason and the order of processing.' },
  )

/**
 * Public result of adding videos to one playlist.
 *
 * @useDeclaredType
 */
export type AddVideosToPlaylistResult = z.output<typeof addVideosToPlaylistOutputSchema>
