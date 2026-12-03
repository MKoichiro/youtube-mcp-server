import { z } from 'zod'

import { errorConfigs } from '#src/errors/errorConfigs'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'

const unconfirmedCode = errorConfigs.PLAYLIST_WRITE_UNCONFIRMED.code

/**
 * Identifies the playlist in every update result.
 *
 * @example
 * ```ts
 * playlistIdSchema.parse('PLstudy')
 * ```
 */
const playlistIdSchema = z.string().regex(PLAYLIST_ID_REGEX)

/**
 * Validates the public error returned for an update that was not sent or was rejected.
 *
 * @example
 * ```json
 * { "code": 3308, "message": "The playlist changed before this update." }
 * ```
 */
const updateErrorSchema = z.strictObject({
  code: z
    .int()
    .refine((code) => code !== unconfirmedCode, 'This code requires an unconfirmed update.')
    .meta({ not: { const: unconfirmedCode } }),
  message: z.string(),
})

/**
 * Returns the normalized playlist ID and the outcome of one update.
 *
 * @example
 * ```json
 * { "playlistId": "PLstudy", "status": "updated", "error": null }
 * ```
 *
 * @example
 * ```json
 * { "playlistId": "PLstudy", "status": "failed", "error": { "code": 3308, "message": "The playlist changed before this update." } }
 * ```
 */
export const updatePlaylistOutputSchema = z.discriminatedUnion('status', [
  z.strictObject({ playlistId: playlistIdSchema, status: z.literal('updated'), error: z.null() }),
  z.strictObject({
    playlistId: playlistIdSchema,
    status: z.enum(['notExecuted', 'failed']),
    error: updateErrorSchema,
  }),
  z.strictObject({
    playlistId: playlistIdSchema,
    status: z.literal('unconfirmed'),
    error: z.strictObject({ code: z.literal(unconfirmedCode), message: z.string() }),
  }),
])

/**
 * Public update result, narrowed by status.
 *
 * @useDeclaredType
 */
export type UpdatePlaylistResult = z.output<typeof updatePlaylistOutputSchema>
