import { failure, type Result, success } from '#lib/result/index'

import type { PlaylistForUpdate } from './parsePlaylistForUpdate.ts'

/** Values validated by the tool before looking up the playlist. */
export interface PlaylistTextFields {
  readonly originalLanguage?: string
  readonly targetLanguage?: string
  readonly title?: string
  readonly description?: string
}

/** A change to the original language, title, or description. */
export type PlaylistTextEdit = PlaylistTextFields &
  (
    | Required<Pick<PlaylistTextFields, 'originalLanguage'>>
    | Required<Pick<PlaylistTextFields, 'title'>>
    | Required<Pick<PlaylistTextFields, 'description'>>
  )

/** The writable original text and non-default translations prepared for a playlist update. */
export type PlaylistUpdateText = Pick<PlaylistForUpdate, 'snippet' | 'localizations'>
type Translation = NonNullable<PlaylistForUpdate['localizations']>[string]
/** The reason the playlist text could not be prepared for an update. */
export type PlaylistTextFailure =
  | 'originalLanguageRequired'
  | 'translationTitleRequired'
  | 'ambiguousTranslation'
  | 'originalTitleRequired'
  | 'previousLanguageUnknown'

/**
 * Finds a translation and its stored key by comparing language codes without case distinctions.
 *
 * @param translations - Non-default translations indexed by their stored language codes.
 * @param language - Requested language code.
 * @returns Its stored entry, undefined for a new language, or a failure for multiple matches.
 */
const findTranslation = (
  translations: ReadonlyMap<string, Translation>,
  language: string,
): Result<[string, Translation] | undefined, 'ambiguousTranslation'> => {
  const key = language.toLowerCase()
  const matches = [...translations].filter(([stored]) => stored.toLowerCase() === key)
  return matches.length > 1 ? failure('ambiguousTranslation') : success(matches[0])
}

/**
 * Sets the original language, then applies the title and description to the selected language.
 *
 * @param original - Validated playlist returned by the settings lookup.
 * @param edit - Validated changes. Omit to preserve the text during a visibility change.
 * @returns The writable snippet and translations, or the reason to stop before sending the update.
 */
export const buildPlaylistUpdateText = (
  original: PlaylistForUpdate,
  edit?: PlaylistTextEdit,
): Result<PlaylistUpdateText, PlaylistTextFailure> => {
  const { originalLanguage, targetLanguage, title, description } = edit ?? {}
  const { defaultLanguage: savedLanguage, ...previousText } = original.snippet
  const previousKey = savedLanguage?.toLowerCase()
  const translations = new Map(
    Object.entries(original.localizations ?? {}).filter(
      ([language]) => language.toLowerCase() !== previousKey,
    ),
  )

  let defaultLanguage = savedLanguage
  let text: Translation = previousText
  if (originalLanguage !== undefined && originalLanguage.toLowerCase() !== previousKey) {
    const destination = findTranslation(translations, originalLanguage)
    if (!destination.ok) {
      return destination
    }
    defaultLanguage = originalLanguage
    if (destination.data !== undefined) {
      if (!savedLanguage?.trim()) {
        return failure('previousLanguageUnknown')
      }
      const [language, translatedText] = destination.data
      translations.delete(language)
      translations.set(savedLanguage, previousText)
      defaultLanguage = language
      text = translatedText
    }
  }

  const changes = {
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
  }
  if (
    targetLanguage === undefined ||
    targetLanguage.toLowerCase() === defaultLanguage?.toLowerCase()
  ) {
    text = { ...text, ...changes }
  } else if (title !== undefined || description !== undefined) {
    if (!defaultLanguage?.trim()) {
      return failure('originalLanguageRequired')
    }
    const target = findTranslation(translations, targetLanguage)
    if (!target.ok) {
      return target
    }
    if (target.data === undefined && title === undefined) {
      return failure('translationTitleRequired')
    }
    const [language, existing] = target.data ?? [targetLanguage, {}]
    translations.set(language, { ...existing, ...changes })
  }

  const originalTitle = text.title
  if (!originalTitle?.trim()) {
    return failure('originalTitleRequired')
  }
  return success({
    snippet: {
      ...text,
      title: originalTitle,
      ...(defaultLanguage === undefined ? {} : { defaultLanguage }),
    },
    ...(translations.size === 0 ? {} : { localizations: Object.fromEntries(translations) }),
  })
}
