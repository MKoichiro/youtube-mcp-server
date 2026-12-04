import { z } from 'zod'

import { languageTagSchema } from '#src/tools/languageTagSchema'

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
  originalLanguage: languageTagSchema
    .describe(
      'BCP 47 tag such as en-US to set as the original language. If it already has a translation, ' +
        'that translation becomes the original and the previous original is kept as a translation.',
    )
    .exactOptional(),
  targetLanguage: languageTagSchema
    .describe(
      'BCP 47 tag such as ja for the title and description. Omit it or use the new original language ' +
        'to edit the original text. Use another tag to edit its translation.',
    )
    .exactOptional(),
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
    | Required<Pick<UpdateFields, 'originalLanguage'>>
  )

const editFields = ['title', 'description', 'privacyStatus', 'originalLanguage'] as const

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
 * { "playlist": "PLstudy", "targetLanguage": "ja", "description": "" }
 * ```
 *
 * @example
 * ```json
 * { "playlist": "PLstudy", "originalLanguage": "ja" }
 * ```
 */
export const updatePlaylistInputSchema = updatePlaylistFieldsSchema
  .refine(
    (input): input is UpdatePlaylistInput => editFields.some((field) => input[field] !== undefined),
    { error: 'Provide at least one of title, description, privacyStatus, or originalLanguage.' },
  )
  .meta({ anyOf: editFields.map((field) => ({ required: [field] })) })
