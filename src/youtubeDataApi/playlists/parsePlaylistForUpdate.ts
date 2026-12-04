import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

/**
 * Converts a resource tag to one quoted, strong If-Match value.
 *
 * @example
 * ```ts
 * strongEtagSchema.parse('revision-1') // '"revision-1"'
 * strongEtagSchema.parse('"revision-1"') // '"revision-1"'
 * ```
 */
const strongEtagSchema = z
  .string()
  .min(1)
  .refine((tag) => tag !== '*' && !tag.startsWith('W/'), 'Expected a specific strong entity tag.')
  .transform((tag) => (tag.startsWith('"') ? tag : `"${tag}"`))
  // RFC 9110 section 8.8.3 permits !, # through ~, and bytes 0x80 through 0xFF inside quotes.
  .pipe(z.string().regex(/^"[!#-~\x80-\xFF]*"$/u, 'Invalid entity tag.'))

/**
 * Reads the title and description present in one registered translation.
 *
 * @example
 * ```ts
 * playlistLocalizationSchema.parse({ title: 'Cours' })
 * playlistLocalizationSchema.parse({ title: 'Cours', description: '' })
 * ```
 */
const playlistLocalizationSchema = z
  .object({
    title: z.string().exactOptional(),
    description: z.string().exactOptional(),
  })
  .refine(
    (entry) => entry.title !== undefined || entry.description !== undefined,
    'Expected a translated title or description.',
  )

/**
 * Reads the original values used to build an update. The tag is ready to send in If-Match.
 *
 * @example
 * ```ts
 * playlistForUpdateSchema.parse({ id: 'PLstudy', etag: 'v1', snippet: { title: 'Study' } })
 * ```
 */
const playlistForUpdateSchema = z.object({
  id: z.string(),
  etag: strongEtagSchema,
  snippet: z.object({
    title: z.string().regex(/\S/u, 'The playlist title must contain a non-whitespace character.'),
    description: z.string().exactOptional(),
    defaultLanguage: z.string().exactOptional(),
  }),
  localizations: z.record(z.string().regex(/^\S+$/u), playlistLocalizationSchema).exactOptional(),
  status: z
    .object({
      podcastStatus: z.enum(['enabled', 'disabled', 'unspecified']).exactOptional(),
    })
    .exactOptional(),
})

/**
 * Reads the original text and registered translations when status was not requested.
 *
 * @example
 * ```ts
 * snippetResponseSchema.parse({ items: [] })
 * ```
 */
const snippetResponseSchema = z.object({
  items: z.array(playlistForUpdateSchema.omit({ status: true })).max(1),
})

/**
 * Requires the status part when the update will set the playlist visibility.
 *
 * @example
 * ```ts
 * snippetAndStatusResponseSchema.parse({
 *   items: [{ id: 'PLstudy', etag: 'v1', snippet: { title: 'Study' }, status: {} }],
 * })
 * ```
 */
const snippetAndStatusResponseSchema = z.object({
  items: z.array(playlistForUpdateSchema.required({ status: true })).max(1),
})

/**
 * Original playlist values and the quoted resource tag for a conditional update.
 *
 * @useDeclaredType
 */
export type PlaylistForUpdate = z.output<typeof playlistForUpdateSchema>

/**
 * Reads the single playlist requested after its ownership has been confirmed.
 *
 * @param data - JSON returned by playlists.list for the requested ID.
 * @param playlistId - Normalized ID that must match the returned playlist.
 * @param includeStatus - Whether the request included the status part for a visibility change.
 * @returns The original values, null for an empty list, or error 3006 for an invalid response.
 */
export const parsePlaylistForUpdate = (
  data: unknown,
  playlistId: string,
  includeStatus: boolean,
): Result<PlaylistForUpdate | null> => {
  const schema = includeStatus ? snippetAndStatusResponseSchema : snippetResponseSchema
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  const [playlist] = parsed.data.items
  if (playlist === undefined) {
    return success(null)
  }
  if (playlist.id !== playlistId) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: [{ path: '$.items.0.id', message: 'Unexpected playlist ID.' }] },
    })
  }
  if (
    playlist.localizations !== undefined &&
    Object.keys(playlist.localizations).length > 0 &&
    !playlist.snippet.defaultLanguage?.trim()
  ) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: {
        details: [
          {
            path: '$.items.0.snippet.defaultLanguage',
            message: 'A default language is required to preserve playlist translations.',
          },
        ],
      },
    })
  }
  return success(playlist)
}
