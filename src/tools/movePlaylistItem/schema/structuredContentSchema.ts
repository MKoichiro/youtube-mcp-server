import { z } from 'zod'

import { errorConfigs } from '#src/errors/errorConfigs'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'

import { movePlaylistItemInputSchema } from './inputSchema.ts'

const unconfirmedCode = errorConfigs.PLAYLIST_WRITE_UNCONFIRMED.code
const rejectedCode = errorConfigs.PLAYLIST_ITEM_MOVE_REJECTED.code
const invalidTargetCode = errorConfigs.PLAYLIST_ITEM_MOVE_TARGET_INVALID.code

/**
 * Identifies the playlist and the exact entry in every move result.
 *
 * @example
 * ```json
 * { "playlistId": "PLstudy", "playlistItemId": "item-B" }
 * ```
 */
const moveTargetSchema = z.strictObject({
  playlistId: z.string().regex(PLAYLIST_ID_REGEX),
  playlistItemId: movePlaylistItemInputSchema.shape.playlistItemId,
})

/**
 * Validates a public move error and publishes the same code restrictions in JSON Schema.
 *
 * @param excludedCodes - Codes reserved for other move outcomes.
 * @returns A strict object schema requiring an integer code and a message.
 *
 * @example
 * ```ts
 * createMoveErrorSchema(unconfirmedCode).parse({ code: 3310, message: 'Manual ordering required.' })
 * ```
 */
const createMoveErrorSchema = (...excludedCodes: number[]) =>
  z.strictObject({
    code: z
      .int()
      .refine((code) => !excludedCodes.includes(code), 'The error code must match the move status.')
      .meta({ not: { enum: excludedCodes } }),
    message: z.string(),
  })

/**
 * Returns the outcome of moving one playlist entry. Only a confirmed move carries its position.
 *
 * @example
 * ```json
 * { "playlistId": "PLstudy", "playlistItemId": "item-B", "status": "moved", "playlistPosition": 2, "error": null }
 * ```
 *
 * @example
 * ```json
 * { "playlistId": "PLstudy", "playlistItemId": "item-B", "status": "unconfirmed", "error": { "code": 3304, "message": "Check the current position of the same playlist item." } }
 * ```
 */
export const movePlaylistItemOutputSchema = z.discriminatedUnion('status', [
  moveTargetSchema.extend({
    status: z.literal('moved'),
    playlistPosition: movePlaylistItemInputSchema.shape.playlistPosition.describe(
      'One-based position of the entry confirmed by YouTube.',
    ),
    error: z.null(),
  }),
  moveTargetSchema.extend({
    status: z.literal('notExecuted'),
    error: createMoveErrorSchema(unconfirmedCode, rejectedCode),
  }),
  moveTargetSchema.extend({
    status: z.literal('failed'),
    error: createMoveErrorSchema(unconfirmedCode, invalidTargetCode),
  }),
  moveTargetSchema.extend({
    status: z.literal('unconfirmed'),
    error: z.strictObject({ code: z.literal(unconfirmedCode), message: z.string() }),
  }),
])

/**
 * Public result of moving one playlist entry, narrowed by status.
 *
 * @useDeclaredType
 */
export type MovePlaylistItemResult = z.output<typeof movePlaylistItemOutputSchema>
