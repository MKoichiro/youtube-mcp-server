import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { MediaResolution, VideoAnalysisRange } from '#src/videoAnalysis'

import {
  AUDIO_TOKENS_PER_SECOND,
  DEFAULT_ESTIMATE_FPS,
  MAX_ANALYSIS_TOKENS,
  MIN_REMAINING_SECONDS,
  TOKENS_PER_FRAME,
} from './analysisLimits.ts'

/** Range and sampling settings from the analyze-video input. */
export type AnalysisRangeInput = {
  /** Requested start in seconds. Omit to start at 0. */
  readonly startSeconds?: number
  /** Requested end in seconds. Omit to end at the end of the video. */
  readonly endSeconds?: number
  /** Frames per second. Omit to estimate with DEFAULT_ESTIMATE_FPS. */
  readonly fps?: number
  /** Media resolution. Omit to estimate with the unspecified entry of TOKENS_PER_FRAME. */
  readonly mediaResolution?: MediaResolution
}

/**
 * Calculates the longest range that one request may analyze with the given settings.
 *
 * @param fps - Requested frames per second, or undefined to use DEFAULT_ESTIMATE_FPS.
 * @param mediaResolution - Requested media resolution, or undefined when omitted.
 * @returns The token limit divided by the estimated tokens per second, rounded down to whole
 * seconds.
 */
const calculateMaxAnalysisSeconds = (
  fps: number | undefined,
  mediaResolution: MediaResolution | undefined,
): number => {
  const tokensPerSecond =
    TOKENS_PER_FRAME[mediaResolution ?? 'unspecified'] * (fps ?? DEFAULT_ESTIMATE_FPS) +
    AUDIO_TOKENS_PER_SECOND
  // Round down so that the estimate stays within the token limit.
  return Math.floor(MAX_ANALYSIS_TOKENS / tokensPerSecond)
}

/**
 * Resolves the range of the video to send to Gemini.
 *
 * @remarks
 * The start defaults to 0. The end is the smaller of the requested end (the video length when
 * omitted) and the video length, cut to the start plus the longest range that the token limit
 * allows. When the cut would leave less than MIN_REMAINING_SECONDS of the requested range, the
 * range ends at the requested end instead, so that a following request never starts in the last
 * seconds of the range. Fractional seconds are kept as given.
 *
 * @param input - Requested range and sampling settings.
 * @param durationSeconds - Video length in seconds. Never null: the handler returns error 3411
 * before calling this function when YouTube does not report the length.
 * @returns The resolved range, or error 2011 with the video length when the start is not before the
 * end of the video or the requested end is not after the start.
 */
export const resolveAnalysisRange = (
  { startSeconds = 0, endSeconds, fps, mediaResolution }: AnalysisRangeInput,
  durationSeconds: number,
): Result<VideoAnalysisRange> => {
  if (startSeconds >= durationSeconds || (endSeconds !== undefined && endSeconds <= startSeconds)) {
    return failure(EN.INPUT_INVALID_ANALYSIS_RANGE, { params: { durationSeconds } })
  }

  const requestedEnd = Math.min(endSeconds ?? durationSeconds, durationSeconds)
  const limitEnd = startSeconds + calculateMaxAnalysisSeconds(fps, mediaResolution)
  return success({
    startSeconds,
    // Leave no part shorter than MIN_REMAINING_SECONDS for a following request.
    endSeconds: requestedEnd - limitEnd < MIN_REMAINING_SECONDS ? requestedEnd : limitEnd,
  })
}
