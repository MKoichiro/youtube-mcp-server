/** Locates grapheme boundaries using a fixed locale, independent of the host default. */
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Result of {@link truncateText}. */
export type TruncatedText = {
  /** Prefix of the input, or the entire input if it fits. */
  readonly text: string
  /** True when truncation removed part of the input. */
  readonly truncated: boolean
}

/**
 * Truncates a string to a maximum number of grapheme clusters.
 *
 * @remarks
 * Intl.Segmenter counts grapheme clusters, which approximate user-perceived characters.
 * Combining sequences and emoji spanning multiple code points stay intact.
 * Whitespace counts, and CRLF counts once. The limit is measured in graphemes.
 *
 * truncated is true only when a grapheme exists beyond the limit.
 * The prefix retains whitespace, normalization, and line endings, with no ellipsis appended.
 * Scanning stops at the first excess grapheme and uses no array proportional to the limit.
 * A zero limit returns an empty string and marks any nonempty input as truncated.
 *
 * The caller must supply a valid limit. No sentinel value denotes unlimited text.
 *
 * @param text - The text to truncate.
 * @param maxChars - Maximum number of grapheme clusters to retain, as a nonnegative integer.
 * @returns The retained prefix and whether truncation occurred.
 *
 * @example
 * ```ts
 * truncateText('a🎉b', 2) // => { text: 'a🎉', truncated: true }
 * ```
 */
export const truncateText = (text: string, maxChars: number): TruncatedText => {
  let charCount = 0
  for (const { index } of segmenter.segment(text)) {
    // Return the prefix ending just before the first excess grapheme.
    if (charCount === maxChars) {
      return { text: text.slice(0, index), truncated: true }
    }
    charCount += 1
  }

  return { text, truncated: false }
}
