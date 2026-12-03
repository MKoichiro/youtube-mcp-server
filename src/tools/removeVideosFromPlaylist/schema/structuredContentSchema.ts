import { z } from 'zod'

import { errorConfigs } from '#src/errors/errorConfigs'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'

import { removeVideosFromPlaylistInputSchema } from './inputSchema.ts'

const playlistItemId = removeVideosFromPlaylistInputSchema.shape.playlistItemIds.element
const missingAtDeletionCode = errorConfigs.PLAYLIST_ITEM_NOT_FOUND_AT_DELETION.code
const writeUnconfirmedCode = errorConfigs.PLAYLIST_WRITE_UNCONFIRMED.code

/**
 * Validates the error details exposed to the client.
 *
 * @example
 * ```json
 * { "code": 3306, "message": "Playlist item not found at deletion time." }
 * ```
 */
const publicErrorSchema = z.strictObject({ code: z.int(), message: z.string() })

/**
 * Validates the outcome for one distinct playlist entry.
 *
 * @example
 * ```json
 * { "playlistItemId": "item-A", "status": "notFound", "error": null }
 * ```
 */
const resultItemSchema = z.discriminatedUnion('status', [
  z.strictObject({
    playlistItemId,
    status: z.enum(['removed', 'notFound', 'notExecuted']),
    error: z.null(),
  }),
  z.strictObject({
    playlistItemId,
    status: z.enum(['failed', 'unconfirmed']),
    error: publicErrorSchema,
  }),
])

/**
 * Validates the ordered results of removing entries from a playlist.
 *
 * @example
 * ```json
 * {
 *   "playlistId": "PLstudy",
 *   "items": [{ "playlistItemId": "item-A", "status": "removed", "error": null }],
 *   "stopReason": null
 * }
 * ```
 *
 * @example
 * ```json
 * {
 *   "playlistId": "PLstudy",
 *   "items": [{ "playlistItemId": "item-A", "status": "notExecuted", "error": null }],
 *   "stopReason": { "code": 3233, "message": "Write access was not granted." }
 * }
 * ```
 */
export const removeVideosFromPlaylistOutputSchema = z
  .strictObject({
    playlistId: z.string().regex(PLAYLIST_ID_REGEX),
    items: z
      .array(resultItemSchema)
      .min(1)
      .refine((items) => new Set(items.map((item) => item.playlistItemId)).size === items.length, {
        error: 'Each playlist item ID must appear only once.',
      })
      .describe('One result per distinct playlist item ID, in order of first occurrence.'),
    stopReason: publicErrorSchema
      .nullable()
      .describe('The operation-wide error, or null on completion.'),
  })
  .refine(
    ({ items, stopReason }) => {
      const stopIndex = items.findIndex(
        ({ status, error }) =>
          status === 'notExecuted' ||
          status === 'unconfirmed' ||
          (status === 'failed' && error.code !== missingAtDeletionCode),
      )
      const stopItem = items[stopIndex]
      if (stopReason === null) {
        return stopItem === undefined
      }
      if (!stopItem || stopReason.code === missingAtDeletionCode) {
        return false
      }
      if ((stopItem.status === 'unconfirmed') !== (stopReason.code === writeUnconfirmedCode)) {
        return false
      }
      if (
        stopItem.error &&
        (stopItem.error.code !== stopReason.code || stopItem.error.message !== stopReason.message)
      ) {
        return false
      }

      // Membership was resolved before deletion, so later entries can already be known to be absent.
      return items
        .slice(stopIndex + 1)
        .every(({ status }) => status === 'notFound' || status === 'notExecuted')
    },
    { error: 'The item results must agree with the stop reason and the order of deletion.' },
  )

/**
 * Public result of removing entries from a playlist.
 *
 * @useDeclaredType
 */
export type RemoveVideosFromPlaylistResult = z.output<typeof removeVideosFromPlaylistOutputSchema>
