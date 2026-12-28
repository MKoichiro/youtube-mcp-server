import type { youtube_v3 } from '@googleapis/youtube'

import { logger } from '#src/logging/index'
import { failure, type Result } from '#src/result/index'
import { runWithTranscriptDeadline } from '#src/tools/videoSubtitles/runWithTranscriptDeadline'
import { normalizeVideoId } from '#src/videoId'
import { convertWebVtt } from '#src/ytDlp/transcript/convertWebVtt'

import { createFirstTranscriptPage } from './createFirstTranscriptPage.ts'
import type { TranscriptStore } from './createTranscriptStore.ts'
import { fetchVideoSubtitles } from './fetchVideoSubtitles.ts'
import { readNextTranscriptPage } from './readNextTranscriptPage.ts'
import type { GetVideoTranscriptInput } from './schema/inputSchema.ts'
import {
  type NoMatchingSubtitles,
  noMatchingSubtitlesSchema,
} from './schema/noMatchingSubtitlesSchema.ts'
import type { TranscriptPage } from './transcriptPage.ts'

/** Shared YouTube client, transcript store, and cleanup tracker for transcript requests. */
export type GetVideoTranscriptDependencies = {
  readonly youtubeClient: youtube_v3.Youtube
  readonly store: TranscriptStore
  /**
   * Registers a cleanup promise synchronously with the shutdown tracker.
   *
   * @param cleanup - Cleanup operation to await at shutdown.
   * @returns No value.
   */
  readonly trackCleanup: (cleanup: Promise<unknown>) => void
}

/**
 * Retrieves the first transcript page or reads a continuation from the store under a single
 * deadline.
 *
 * @remarks
 * For an initial request, registers cleanup as acquisition starts and waits only for the result.
 * Logs the total number of partially unreadable segments after parsing.
 *
 * @param input - Validated video reference with optional preferences, or a continuation cursor.
 * @param dependencies - Server-provided client, storage, and cleanup tracker.
 * @param requestSignal - Signal carrying cancellation from the MCP client.
 * @returns A promise resolving to a transcript page or an input, acquisition, parsing, paging, or
 * timeout failure. Only error 3119 includes a complete list of alternatives.
 * @throws Rejects with the client's abort reason or an unexpected processing exception.
 */
export const handleGetVideoTranscript = (
  input: GetVideoTranscriptInput,
  { youtubeClient, store, trackCleanup }: GetVideoTranscriptDependencies,
  requestSignal: AbortSignal,
): Promise<Result<TranscriptPage, NoMatchingSubtitles>> =>
  runWithTranscriptDeadline<TranscriptPage, NoMatchingSubtitles>(
    requestSignal,
    async (signal, checkDeadline) => {
      if (input.cursor !== undefined) {
        return readNextTranscriptPage(input.cursor, store, checkDeadline)
      }

      const { video, ...preferences } = input
      const normalized = normalizeVideoId(video)
      checkDeadline()
      if (!normalized.ok) {
        return normalized
      }

      const acquisition = fetchVideoSubtitles(
        normalized.data,
        preferences,
        youtubeClient,
        signal,
        checkDeadline,
      )
      trackCleanup(acquisition.cleanup)
      const retrieved = await acquisition.result
      checkDeadline()
      if (!retrieved.ok) {
        if (retrieved.data === undefined) {
          return retrieved
        }
        const { error, data: subtitles } = retrieved
        return failure(
          error,
          noMatchingSubtitlesSchema.parse({
            videoId: normalized.data,
            error: { code: error.code, message: error.message },
            subtitles,
          }),
        )
      }

      const { videoId, language, subtitleType, webVtt } = retrieved.data
      const converted = convertWebVtt(webVtt, checkDeadline)
      if (!converted.ok) {
        return converted
      }

      const segments = converted.data
      let affectedSegmentCount = 0
      for (const segment of segments) {
        checkDeadline()
        if (segment.error !== undefined) {
          affectedSegmentCount += 1
        }
      }
      checkDeadline()
      if (affectedSegmentCount > 0) {
        logger.warn('transcript.conversion.segment_errors', { params: { affectedSegmentCount } })
      }

      return createFirstTranscriptPage(
        { videoId, language, subtitleType, segments },
        store,
        checkDeadline,
      )
    },
  )
