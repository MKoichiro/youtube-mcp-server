import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { buildTranscriptPage, MAX_TRANSCRIPT_PAGE_CHARACTERS } from './buildTranscriptPage.ts'
import type { TranscriptStore } from './createTranscriptStore.ts'
import type { TranscriptPosition } from './transcriptCursor.ts'
import { decodeTranscriptCursor } from './transcriptCursorCodec.ts'
import type { TranscriptData } from './transcriptData.ts'
import type { TranscriptPageResult } from './transcriptPageResult.ts'

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/**
 * Checks that a decoded position points to the beginning of a segment or a grapheme in its text.
 *
 * @param transcript - Complete transcript from storage.
 * @param position - Decoded segment index and UTF-16 text offset.
 * @returns True for a readable position. Empty or null text can be read at offset zero.
 */
const isReadablePosition = (transcript: TranscriptData, position: TranscriptPosition): boolean => {
  const segment = transcript.segments[position.segmentIndex]
  if (segment === undefined) {
    return false
  }
  if (position.textOffset === 0) {
    return true
  }

  const text = segment.text
  return (
    text !== null &&
    position.textOffset < text.length &&
    segmenter.segment(text).containing(position.textOffset)?.index === position.textOffset
  )
}

/**
 * Reads the page identified by a cursor and records successful use of the stored transcript.
 *
 * @remarks
 * Repeated reads of a cursor produce the same page. A failed build leaves the usage time unchanged.
 * A transcript that expires during generation cannot be returned.
 *
 * @param cursor - Cursor from the continuation request.
 * @param store - Store holding the initial retrieval.
 * @param checkDeadline - Optional cancellation or timeout check.
 * @returns The continuation page or a failure for an invalid cursor, unavailable transcript, or
 * excessive page size.
 * @throws Propagates deadline exceptions and unexpected storage or page generation errors.
 */
export const readNextTranscriptPage = (
  cursor: string,
  store: TranscriptStore,
  checkDeadline?: () => void,
): TranscriptPageResult => {
  checkDeadline?.()
  const payload = decodeTranscriptCursor(cursor)
  checkDeadline?.()
  if (payload === null) {
    return failure(EN.INPUT_INVALID_TRANSCRIPT_CURSOR)
  }

  const transcript = store.peek(payload.transcriptId)
  checkDeadline?.()
  if (transcript === null) {
    return failure(EN.TRANSCRIPT_RESULT_UNAVAILABLE)
  }
  const readable = isReadablePosition(transcript, payload.position)
  checkDeadline?.()
  if (!readable) {
    return failure(EN.INPUT_INVALID_TRANSCRIPT_CURSOR)
  }

  const page = buildTranscriptPage(
    transcript,
    payload.transcriptId,
    payload.position,
    checkDeadline,
  )
  if (page === null) {
    return failure(EN.TRANSCRIPT_PAGE_TOO_LARGE, {
      params: { limitCharacters: MAX_TRANSCRIPT_PAGE_CHARACTERS },
    })
  }
  if (!store.touch(payload.transcriptId, checkDeadline)) {
    return failure(EN.TRANSCRIPT_RESULT_UNAVAILABLE)
  }
  return success(page)
}
