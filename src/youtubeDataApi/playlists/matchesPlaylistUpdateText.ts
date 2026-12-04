import { z } from 'zod'

import type { PlaylistTextFields, PlaylistUpdateText } from './buildPlaylistUpdateText.ts'

type TextFields = NonNullable<PlaylistUpdateText['localizations']>[string]

/**
 * Reads the text fields of one language, preserving missing fields.
 *
 * @example
 * ```ts
 * textFieldsSchema.parse({ title: 'Study' })
 * textFieldsSchema.parse({ description: '' })
 * ```
 */
const textFieldsSchema = z.object({
  title: z.string().exactOptional(),
  description: z.string().exactOptional(),
})

/**
 * Reads the original text and language dictionary from a playlist update response.
 *
 * @example
 * ```ts
 * responseTextSchema.parse({ snippet: { title: 'Study' } })
 * responseTextSchema.parse({
 *   snippet: { title: 'Study', defaultLanguage: 'en' },
 *   localizations: { ja: { title: '講義' } },
 * })
 * ```
 */
const responseTextSchema = z.object({
  snippet: textFieldsSchema.extend({
    title: z.string(),
    defaultLanguage: z.string().exactOptional(),
  }),
  localizations: z
    .custom<Record<string, unknown>>(
      (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
    )
    .exactOptional(),
})

/**
 * Compares one language's text, optionally treating an empty and an omitted description alike.
 *
 * @param expected - Text submitted for this language.
 * @param returned - Text read from the response for the same language.
 * @param allowEmptyDescription - Whether either representation of a blank description is valid.
 * @returns True if the row contains text fields and its title and description match.
 */
const matchesTextFields = (
  expected: TextFields,
  returned: TextFields,
  allowEmptyDescription: boolean,
): boolean =>
  (returned.title !== undefined || returned.description !== undefined) &&
  expected.title === returned.title &&
  (expected.description === returned.description ||
    (allowEmptyDescription && (expected.description ?? '') === (returned.description ?? '')))

/**
 * Checks the original text, all translations and any returned copy of the original language.
 *
 * @param sent - Original text and translations submitted in the update.
 * @param response - Playlist resource returned by the update.
 * @param edit - Text edit used to identify an explicit clear. Omit for a visibility-only update.
 * @param swappedFromLanguage - Language of the former original. Omit when no texts traded places.
 * @returns True if the response accounts for every language and its expected text.
 */
export const matchesPlaylistUpdateText = (
  sent: PlaylistUpdateText,
  response: unknown,
  edit?: Pick<PlaylistTextFields, 'description' | 'targetLanguage'>,
  swappedFromLanguage?: string,
): boolean => {
  const parsed = responseTextSchema.safeParse(response)
  if (!parsed.success) {
    return false
  }

  const originalLanguage = sent.snippet.defaultLanguage?.toLowerCase()
  const targetLanguage = edit?.targetLanguage?.toLowerCase() ?? originalLanguage
  const previousLanguage = swappedFromLanguage?.toLowerCase()

  /**
   * Identifies a moved language or a description explicitly cleared by this edit.
   *
   * @param language - Case-normalized code, or undefined for an original without a language.
   * @param fields - Text sent for this language.
   * @returns Whether an empty description can be returned with or without its key.
   */
  const allowsEmptyDescription = (language: string | undefined, fields: TextFields): boolean =>
    (previousLanguage !== undefined &&
      (language === originalLanguage || language === previousLanguage)) ||
    (language === targetLanguage && edit?.description === '' && fields.description === '')

  const originalAllowsEmpty = allowsEmptyDescription(originalLanguage, sent.snippet)
  const { snippet, localizations } = parsed.data
  if (
    snippet.defaultLanguage?.toLowerCase() !== originalLanguage ||
    !matchesTextFields(sent.snippet, snippet, originalAllowsEmpty)
  ) {
    return false
  }

  const remaining = new Map<string, TextFields>()
  // A response may include the original language as a row alongside the translations.
  if (originalLanguage !== undefined) {
    remaining.set(originalLanguage, sent.snippet)
  }
  for (const [key, fields] of Object.entries(sent.localizations ?? {})) {
    const language = key.toLowerCase()
    if (remaining.has(language)) {
      return false
    }
    remaining.set(language, fields)
  }

  for (const [key, value] of Object.entries(localizations ?? {})) {
    const language = key.toLowerCase()
    const expected = remaining.get(language)
    const row = textFieldsSchema.safeParse(value)
    if (
      expected === undefined ||
      !row.success ||
      !matchesTextFields(expected, row.data, allowsEmptyDescription(language, expected))
    ) {
      return false
    }
    remaining.delete(language)
  }

  // The original was already checked in snippet. Only translation rows are required here.
  if (originalLanguage !== undefined) {
    remaining.delete(originalLanguage)
  }
  return remaining.size === 0
}
