import { z } from 'zod'

/**
 * Reads the playlist reference and preserves each supplied edit.
 *
 * @example
 * ```json
 * { "playlist": "PLstudy", "description": "" }
 * ```
 */
const updatePlaylistFieldsSchema = z.strictObject({
  playlist: z.string().describe('ID or URL of a playlist created by the selected channel.'),
  title: z
    .string()
    .regex(/\S/u, 'The playlist title must contain a non-whitespace character.')
    .describe('New playlist title, preserved as supplied.')
    .exactOptional(),
  description: z
    .string()
    .describe('New description. Pass an empty string to clear it, or omit it to keep it.')
    .exactOptional(),
  privacyStatus: z
    .enum(['private', 'unlisted', 'public'])
    .describe('New visibility. Omit it to keep the current visibility.')
    .exactOptional(),
})

/**
 * Playlist reference and optional edit fields before requiring at least one change.
 *
 * @useDeclaredType
 */
export type UpdateFields = z.output<typeof updatePlaylistFieldsSchema>

/** Validated playlist reference with at least one edit. */
export type UpdatePlaylistInput = UpdateFields &
  (
    | Required<Pick<UpdateFields, 'title'>>
    | Required<Pick<UpdateFields, 'description'>>
    | Required<Pick<UpdateFields, 'privacyStatus'>>
  )

/**
 * Requires at least one edit in addition to the playlist reference.
 *
 * @example
 * ```json
 * { "playlist": "PLstudy", "title": " Exam review ", "privacyStatus": "unlisted" }
 * ```
 *
 * @example
 * ```json
 * { "playlist": "PLstudy", "description": "" }
 * ```
 */
export const updatePlaylistInputSchema = updatePlaylistFieldsSchema
  .refine(
    (input): input is UpdatePlaylistInput =>
      input.title !== undefined ||
      input.description !== undefined ||
      input.privacyStatus !== undefined,
    { error: 'Provide at least one of title, description, or privacyStatus.' },
  )
  .meta({ minProperties: 2 })
