/**
 * Matches a canonical subtitle tag against the components specified in one preference.
 *
 * @remarks
 * A variant or extension in the preference requires an exact match. A missing script
 * or region is never inferred from the other components.
 *
 * @param requested - Canonical language tag from the validated preferences.
 * @param language - Canonical subtitle tag, or null for an unknown language.
 * @returns True if the subtitle satisfies every requested component.
 */
export const matchSubtitleLanguage = (requested: string, language: string | null): boolean => {
  if (language === null) {
    return false
  }
  if (requested === language) {
    return true
  }

  const preference = new Intl.Locale(requested)
  const { language: primary, script, region } = preference
  if ([primary, script, region].filter(Boolean).join('-') !== requested) {
    return false
  }

  const subtitle = new Intl.Locale(language)
  return (
    primary === subtitle.language &&
    (script === undefined || script === subtitle.script) &&
    (region === undefined || region === subtitle.region)
  )
}
