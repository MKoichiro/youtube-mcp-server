import { z } from 'zod'

import { errorConfigs } from '#src/errors/errorConfigs'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'

const unconfirmedCode = errorConfigs.PLAYLIST_WRITE_UNCONFIRMED.code

/**
 * Identifies the playlist in every deletion result.
 *
 * @example
 * ```ts
 * playlistIdSchema.parse('PLstudy')
 * ```
 */
const playlistIdSchema = z.string().regex(PLAYLIST_ID_REGEX)

/**
 * Validates the public error for a deletion that was not sent or was rejected.
 *
 * @example
 * ```json
 * { "code": 3305, "message": "YouTube could not find the playlist when deletion was requested. Check the channel and playlist ID." }
 * ```
 */
const deletionErrorSchema = z.strictObject({
  code: z
    .int()
    .refine((code) => code !== unconfirmedCode, 'This code requires an unconfirmed deletion.')
    .meta({ not: { const: unconfirmedCode } }),
  message: z.string(),
})

/**
 * Returns the normalized playlist ID and the outcome of one deletion.
 *
 * @example
 * ```json
 * { "playlistId": "PLstudy", "status": "deleted", "error": null }
 * ```
 *
 * @example
 * ```json
 * {
 *   "playlistId": "PLstudy",
 *   "status": "unconfirmed",
 *   "error": {
 *     "code": 3304,
 *     "message": "The write may have taken effect. Check the target playlist on YouTube before deciding whether to try again."
 *   }
 * }
 * ```
 */
export const deletePlaylistOutputSchema = z.discriminatedUnion('status', [
  z.strictObject({ playlistId: playlistIdSchema, status: z.literal('deleted'), error: z.null() }),
  z.strictObject({
    playlistId: playlistIdSchema,
    status: z.enum(['notExecuted', 'failed']),
    error: deletionErrorSchema,
  }),
  z.strictObject({
    playlistId: playlistIdSchema,
    status: z.literal('unconfirmed'),
    error: z.strictObject({ code: z.literal(unconfirmedCode), message: z.string() }),
  }),
])

/**
 * Public deletion result, narrowed by status.
 *
 * @useDeclaredType
 */
export type DeletePlaylistResult = z.output<typeof deletePlaylistOutputSchema>
