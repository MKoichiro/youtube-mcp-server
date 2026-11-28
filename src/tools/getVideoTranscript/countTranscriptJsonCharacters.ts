import type { TranscriptPage, TranscriptPageSegment } from './transcriptPage.ts'

// Use the same locale and grapheme segmentation as truncateText.
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Number of graphemes between deadline checks. */
const DEADLINE_CHECK_INTERVAL = 1_024

/**
 * Counts graphemes in serialized page or segment JSON up to a limit.
 *
 * @remarks
 * The count includes keys, quotes, escaping, errors, and the cursor. Serialization covers the full
 * value, but scanning stops once the limit is exceeded.
 *
 * @param value - Page, segment, or fragment in its public shape.
 * @param maxChars - Nonnegative safe integer limit.
 * @param checkDeadline - Optional cancellation or timeout check during counting.
 * @returns The exact grapheme count within the limit, or maxChars + 1 on overflow.
 * @throws A RangeError for an invalid limit, or the reason thrown by the deadline check.
 */
export const countTranscriptJsonCharacters = (
  value: TranscriptPage | TranscriptPageSegment,
  maxChars: number,
  checkDeadline?: () => void,
): number => {
  if (!Number.isSafeInteger(maxChars) || maxChars < 0) {
    throw new RangeError('Expected a nonnegative safe integer for the character limit.')
  }

  checkDeadline?.()
  const iterator = segmenter.segment(JSON.stringify(value))[Symbol.iterator]()
  let charCount = 0

  while (charCount <= maxChars) {
    if (charCount % DEADLINE_CHECK_INTERVAL === 0) {
      checkDeadline?.()
    }
    if (iterator.next().done) {
      break
    }
    charCount += 1
  }

  checkDeadline?.()
  return charCount
}
