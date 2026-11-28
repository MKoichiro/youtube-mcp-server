import { randomUUID } from 'node:crypto'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { buildTranscriptPage, MAX_TRANSCRIPT_PAGE_CHARACTERS } from './buildTranscriptPage.ts'
import { MAX_TRANSCRIPT_STORE_BYTES, type TranscriptStore } from './createTranscriptStore.ts'
import type { TranscriptData } from './transcriptData.ts'
import type { TranscriptPageResult } from './transcriptPageResult.ts'

/**
 * Builds the first page and saves the complete transcript under a new ID before returning the page.
 *
 * @remarks
 * A failed page build does not evict existing results. The same storage limits apply to empty and
 * single-page transcripts.
 *
 * @param transcript - Retrieved and parsed transcript before pagination.
 * @param store - Store shared by this server.
 * @param checkDeadline - Optional cancellation or timeout check.
 * @returns The first page or a failure when the page or transcript exceeds its limit.
 * @throws Propagates exceptions from the deadline check and storage operations.
 */
export const createFirstTranscriptPage = (
  transcript: TranscriptData,
  store: TranscriptStore,
  checkDeadline?: () => void,
): TranscriptPageResult => {
  checkDeadline?.()
  const transcriptId = randomUUID()
  const page = buildTranscriptPage(transcript, transcriptId, undefined, checkDeadline)
  if (page === null) {
    return failure(EN.TRANSCRIPT_PAGE_TOO_LARGE, {
      params: { limitCharacters: MAX_TRANSCRIPT_PAGE_CHARACTERS },
    })
  }
  if (!store.save(transcriptId, transcript, checkDeadline)) {
    return failure(EN.TRANSCRIPT_STORE_LIMIT_EXCEEDED, {
      params: { limitBytes: MAX_TRANSCRIPT_STORE_BYTES },
    })
  }
  return success(page)
}
