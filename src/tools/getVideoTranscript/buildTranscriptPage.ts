import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

import { countTranscriptJsonCharacters } from './countTranscriptJsonCharacters.ts'
import { sliceTranscriptText } from './sliceTranscriptText.ts'
import type { TranscriptPosition } from './transcriptCursor.ts'
import { encodeTranscriptCursor } from './transcriptCursorCodec.ts'
import type { TranscriptData } from './transcriptData.ts'
import type { TranscriptPage, TranscriptPageSegment } from './transcriptPage.ts'

/** Maximum grapheme count of an entire serialized transcript page. */
export const MAX_TRANSCRIPT_PAGE_CHARACTERS = 50_000

/**
 * Copies a segment and its error before returning it to a caller.
 *
 * @param segment - Stored transcript segment.
 * @returns A segment sharing no mutable error object with the stored copy.
 */
const copySegment = (segment: TranscriptSegment): TranscriptSegment =>
  segment.error === undefined
    ? {
        startSeconds: segment.startSeconds,
        endSeconds: segment.endSeconds,
        text: segment.text,
      }
    : {
        startSeconds: segment.startSeconds,
        endSeconds: segment.endSeconds,
        text: segment.text,
        error: { message: segment.error.message },
      }

/**
 * Builds a page from a validated position within a stored transcript.
 *
 * @remarks
 * Whole segments are preferred. If the first segment cannot fit, split its text and mark every
 * fragment, including the last, as partial.
 * Reuses per-segment counts and verifies the final JSON. The last page can fit more text because its
 * cursor is null.
 *
 * @param transcript - Transcript before pagination.
 * @param transcriptId - UUID v4 assigned to this stored result.
 * @param position - Validated read position. Defaults to the start.
 * @param checkDeadline - Optional callback that throws on timeout or cancellation.
 * @returns A page within the character limit, or null if none fits. Empty transcripts have an empty
 * page and a null cursor.
 * @throws A RangeError for an invalid position or a sparse transcript, a ZodError if cursor
 * construction receives an invalid retrieval ID, or the reason thrown by the deadline check.
 */
export const buildTranscriptPage = (
  transcript: TranscriptData,
  transcriptId: string,
  position: TranscriptPosition = { segmentIndex: 0, textOffset: 0 },
  checkDeadline?: () => void,
): TranscriptPage | null => {
  checkDeadline?.()
  const limit = MAX_TRANSCRIPT_PAGE_CHARACTERS
  /**
   * Counts serialized graphemes using the page limit.
   *
   * @param value - Page or segment in public output form.
   * @returns The exact count or the limit plus one on overflow.
   * @throws Propagates the deadline check's exception.
   */
  const countCharacters = (value: TranscriptPage | TranscriptPageSegment): number =>
    countTranscriptJsonCharacters(value, limit, checkDeadline)
  /**
   * Combines a page's segments with the stored transcript metadata.
   *
   * @param segments - Segments or fragments in read order.
   * @param nextCursor - Continuation cursor, or null on the final page.
   * @returns The candidate public page.
   */
  const createPage = (
    segments: readonly TranscriptPageSegment[],
    nextCursor: string | null,
  ): TranscriptPage => ({
    videoId: transcript.videoId,
    language: transcript.language,
    subtitleType: transcript.subtitleType,
    segments,
    nextCursor,
  })
  /**
   * Verifies the final serialized page against the character limit.
   *
   * @param page - Fully assembled public page.
   * @returns The page if it fits, or null on overflow.
   * @throws Propagates the deadline check's exception.
   */
  const finishPage = (page: TranscriptPage): TranscriptPage | null =>
    countCharacters(page) <= limit ? page : null
  /**
   * Encodes the position of the first unread text.
   *
   * @param segmentIndex - Index in the original transcript.
   * @param textOffset - UTF-16 offset within the segment.
   * @returns The cursor for the next page.
   * @throws A ZodError if the transcript ID or position fails validation.
   */
  const createCursor = (segmentIndex: number, textOffset: number): string =>
    encodeTranscriptCursor({
      version: 1,
      transcriptId,
      position: { segmentIndex, textOffset },
    })

  const { segmentIndex, textOffset } = position
  if (!Number.isSafeInteger(segmentIndex) || segmentIndex < 0) {
    throw new RangeError('Expected a nonnegative safe integer for the segment index.')
  }
  if (transcript.segments.length === 0 && segmentIndex === 0 && textOffset === 0) {
    return finishPage(createPage([], null))
  }

  const first = transcript.segments[segmentIndex]
  if (first === undefined) {
    throw new RangeError('Expected the segment index to identify an existing segment.')
  }
  if (
    (first.text === null && textOffset !== 0) ||
    (first.text !== null && textOffset > 0 && textOffset >= first.text.length)
  ) {
    throw new RangeError('Expected the text offset to identify unread text.')
  }
  const firstSlice = first.text === null ? null : sliceTranscriptText(first.text, textOffset, limit)

  // Count each segment's JSON and its separating comma inside the empty array.
  const frameChars = countCharacters(createPage([], null))
  if (frameChars > limit) {
    return null
  }
  /**
   * Checks whether segments and a cursor fit in the page's JSON envelope.
   *
   * @param segmentChars - Sum of serialized grapheme counts for the segments.
   * @param segmentCount - Number of segments, used to count separators.
   * @param nextCursor - Encoded continuation cursor, or null on the final page.
   * @returns True if the page fits within the grapheme limit.
   */
  const fits = (segmentChars: number, segmentCount: number, nextCursor: string | null): boolean => {
    // The ASCII cursor replaces the four characters of null with a quoted string.
    const cursorChars = nextCursor === null ? 0 : nextCursor.length - 2
    return frameChars + segmentChars + Math.max(0, segmentCount - 1) + cursorChars <= limit
  }

  const segments: TranscriptPageSegment[] = []
  let segmentChars = 0
  let acceptedCount = 0
  let acceptedCursor: string | null = null

  for (let index = segmentIndex; index < transcript.segments.length; index += 1) {
    checkDeadline?.()
    const original = transcript.segments[index]
    if (original === undefined) {
      throw new RangeError('Expected a transcript without missing segments.')
    }
    const textSlice =
      index === segmentIndex
        ? firstSlice
        : original.text === null
          ? null
          : sliceTranscriptText(original.text, 0, limit)

    // Split oversized text without serializing the entire segment.
    if (textSlice !== null && textSlice.nextTextOffset !== null) {
      break
    }

    const copied = copySegment(original)
    const segment: TranscriptPageSegment =
      index === segmentIndex && textOffset > 0 && textSlice !== null
        ? { ...copied, text: textSlice.text, partial: true }
        : copied
    const nextSegmentChars = segmentChars + countCharacters(segment)
    if (!fits(nextSegmentChars, segments.length + 1, null)) {
      break
    }
    segments.push(segment)
    segmentChars = nextSegmentChars

    const nextCursor = index + 1 === transcript.segments.length ? null : createCursor(index + 1, 0)
    if (fits(segmentChars, segments.length, nextCursor)) {
      acceptedCount = segments.length
      acceptedCursor = nextCursor
    }
    // Keep scanning in case the remaining segments fit with a shorter terminal null cursor.
  }

  checkDeadline?.()
  if (acceptedCount > 0) {
    return finishPage(createPage(segments.slice(0, acceptedCount), acceptedCursor))
  }
  if (first.text === null || firstSlice === null || firstSlice.text.length === 0) {
    return null
  }

  // Split the first segment only when it cannot fit on its own.
  const copied = copySegment(first)
  let lower = 1
  let upper = limit
  let bestPage: TranscriptPage | null = null

  while (lower <= upper) {
    checkDeadline?.()
    const middle = Math.floor((lower + upper) / 2)
    const fragmentText = sliceTranscriptText(firstSlice.text, 0, middle).text
    const nextTextOffset = textOffset + fragmentText.length

    // The segment end was checked above. Search only for offsets within this segment.
    if (nextTextOffset === first.text.length) {
      upper = middle - 1
      continue
    }

    const fragment: TranscriptPageSegment = { ...copied, text: fragmentText, partial: true }
    const nextCursor = createCursor(segmentIndex, nextTextOffset)
    if (fits(countCharacters(fragment), 1, nextCursor)) {
      bestPage = createPage([fragment], nextCursor)
      lower = middle + 1
    } else {
      upper = middle - 1
    }
  }

  checkDeadline?.()
  return bestPage === null ? null : finishPage(bestPage)
}
