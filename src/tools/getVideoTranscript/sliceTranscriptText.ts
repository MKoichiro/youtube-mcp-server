import { truncateText } from '#lib/text/truncateText'

// Check slice offsets against grapheme boundaries in the original text.
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** A slice of subtitle text and the offset at which to resume within the same segment. */
export type TranscriptTextSlice = {
  /** Text copied verbatim from the original segment. */
  readonly text: string
  /** UTF-16 offset in the original text, or null when the end was reached. */
  readonly nextTextOffset: number | null
}

/**
 * Slices subtitle text at grapheme boundaries without changing whitespace, punctuation, or encoding.
 *
 * @remarks
 * An offset at the end returns empty text and a null next offset. A zero limit with remaining text
 * returns the original offset.
 *
 * @param text - Entire formatted segment text before pagination.
 * @param textOffset - UTF-16 offset at a grapheme boundary or the end of the text.
 * @param maxChars - Maximum number of original graphemes, as a nonnegative safe integer.
 * @returns The text slice and next offset, or a null next offset at the end.
 * @throws A RangeError for an invalid limit or an offset outside the text or inside a grapheme.
 */
export const sliceTranscriptText = (
  text: string,
  textOffset: number,
  maxChars: number,
): TranscriptTextSlice => {
  if (!Number.isSafeInteger(textOffset) || textOffset < 0 || textOffset > text.length) {
    throw new RangeError('Expected a valid UTF-16 offset within the text.')
  }
  if (!Number.isSafeInteger(maxChars) || maxChars < 0) {
    throw new RangeError('Expected a nonnegative safe integer for the character limit.')
  }
  if (
    textOffset < text.length &&
    segmenter.segment(text).containing(textOffset)?.index !== textOffset
  ) {
    throw new RangeError('Expected the text offset to be a grapheme boundary.')
  }

  const result = truncateText(text.slice(textOffset), maxChars)
  return {
    text: result.text,
    nextTextOffset: result.truncated ? textOffset + result.text.length : null,
  }
}
