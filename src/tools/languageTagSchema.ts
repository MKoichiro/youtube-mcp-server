import { z } from 'zod'

/**
 * Checks whether the current Node.js runtime accepts a language tag.
 *
 * @param value - Language tag supplied to a tool.
 * @returns True if Intl accepts the tag.
 */
const isLanguageTag = (value: string): boolean => {
  try {
    Intl.getCanonicalLocales(value)
    return true
  } catch {
    return false
  }
}

/**
 * Validates a language tag and preserves its original spelling.
 *
 * @example
 * ```ts
 * languageTagSchema.parse('en-US') // 'en-US'
 * languageTagSchema.parse('EN-us') // 'EN-us'
 * languageTagSchema.safeParse('en_US').success // false
 * ```
 */
export const languageTagSchema = z.string().refine(isLanguageTag, {
  error: 'Expected a BCP 47 language tag such as ja, en-GB, or zh-TW',
})
