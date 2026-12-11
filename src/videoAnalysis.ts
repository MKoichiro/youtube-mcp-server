import type { Result } from '#src/result/index'

/**
 * Gemini media resolution values accepted by analyze-video.
 *
 * @remarks
 * The input schema and the Gemini request both use this list. The values are Gemini's own names,
 * so the request sends them unchanged. ultra_high is left out because Gemini does not support it
 * for video: in measurements on 2026-12-11, gemini-3.5-flash-lite and gemini-4-hydrogen both
 * rejected it with HTTP 400, also for a 4K video.
 */
export const MEDIA_RESOLUTIONS = ['low', 'medium', 'high'] as const

/**
 * A Gemini media resolution value.
 *
 * @useDeclaredType
 */
export type MediaResolution = (typeof MEDIA_RESOLUTIONS)[number]

/** A span of the video, measured in seconds from the beginning of the video. */
export type VideoAnalysisRange = {
  /** Start position in seconds. Zero or greater, and less than the video length. */
  readonly startSeconds: number
  /** End position in seconds. Greater than startSeconds and no greater than the video length. */
  readonly endSeconds: number
}

/** Normalized input for one Gemini analysis of a video range. */
export type VideoAnalysisRequest = {
  /** Normalized video ID. */
  readonly videoId: string
  /** Range resolved from the input, the video length, and the token limit. */
  readonly range: VideoAnalysisRange
  /** Frames to sample per second. Omit to leave Gemini's default in effect. */
  readonly fps?: number
  /** Media resolution for the video frames. Omit to leave Gemini's default in effect. */
  readonly mediaResolution?: MediaResolution
  /** The client's question, sent unchanged. */
  readonly question: string
  /** Gemini model name used for this request. */
  readonly model: string
}

/** A scene that Gemini cites as evidence for its answer. */
export type VideoAnalysisEvidence = {
  /** Start of the scene in seconds from the beginning of the video, converted from Gemini's time. */
  readonly startSeconds: number
  /** End of the scene in seconds from the beginning of the video. Not less than startSeconds. */
  readonly endSeconds: number
  /** What the scene shows or what can be heard in it. */
  readonly description: string
}

/**
 * Gemini's checked answer to one analysis request.
 *
 * @remarks
 * The answer is kept as Gemini returned it. The evidence times are converted from Gemini's time
 * text to seconds without changing the positions. Evidence outside the analyzed range is not
 * removed, so clients can compare it with the range.
 */
export type VideoAnalysis = {
  /** Gemini's answer, unchanged. */
  readonly answer: string
  /** Scenes supporting the answer. Empty when Gemini cites none. */
  readonly evidence: readonly VideoAnalysisEvidence[]
}

/**
 * Analyzes a range of a video with a multimodal model.
 *
 * @remarks
 * The tool layer depends on this type and src/gemini implements it, so neither layer imports the
 * other.
 */
export type VideoAnalyzer = {
  /**
   * Sends one analysis request without retrying.
   *
   * @param request - Video, range, optional sampling settings, question, and model.
   * @param signal - Signal that combines the time limit and MCP cancellation.
   * @returns A promise resolving to the checked answer and evidence, or to a failure classified
   * from Gemini's response or error.
   * @throws Rejects with signal.reason after the signal aborts, so the caller can tell expiry from
   * cancellation.
   */
  readonly analyze: (
    request: VideoAnalysisRequest,
    signal: AbortSignal,
  ) => Promise<Result<VideoAnalysis>>
}
