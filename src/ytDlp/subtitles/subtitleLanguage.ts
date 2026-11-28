/** Language codes used for comparison. For en-US, full is en-US and primary is en. */
export type LanguageCode = { readonly full: string; readonly primary: string }

/**
 * Normalizes a subtitle or audio language code for exact and primary-language comparisons.
 *
 * @param value - Source language code, or null when unavailable.
 * @returns Normalized full and primary codes, or null when the language cannot be identified.
 * @throws Propagates unexpected locale errors. Invalid language tags yield null.
 */
export const readLanguageCode = (value: string | null): LanguageCode | null => {
  if (value === null) {
    return null
  }
  try {
    const locale = new Intl.Locale(value.trim())
    const primary = locale.language
    // Treat und (undetermined) the same as a missing primary language.
    if (!primary || primary === 'und') {
      return null
    }
    return { full: locale.toString(), primary }
  } catch (cause) {
    if (cause instanceof RangeError) {
      return null
    }
    throw cause
  }
}

/**
 * Canonical subtitle language for comparison and output, or null for an unidentified language.
 *
 * @param value - Source language code, or null if unavailable.
 * @returns The normalized full language tag, or null when the language cannot be identified.
 * @throws Propagates unexpected locale errors from readLanguageCode.
 */
export const normalizeSubtitleLanguage = (value: string | null): string | null =>
  readLanguageCode(value)?.full ?? null
