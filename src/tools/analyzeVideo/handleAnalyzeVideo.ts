import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { runWithDeadline } from '#src/tools/runWithDeadline'
import type { VideoAnalyzer } from '#src/videoAnalysis'
import { normalizeVideoId } from '#src/videoId'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'

import { ANALYSIS_TIMEOUT_MS } from './analysisLimits.ts'
import { resolveAnalysisRange } from './resolveAnalysisRange.ts'
import type { AnalyzeVideoInput } from './schema/inputSchema.ts'
import type { AnalyzeVideoResult } from './schema/structuredContentSchema.ts'

/** Analyzer and model name, created at startup only when a Gemini API key is configured. */
export type VideoAnalysisDependency = {
  /** Analyzer that sends one request to Gemini per call. */
  readonly analyzer: VideoAnalyzer
  /** Model name sent with each request and reported in the result. */
  readonly model: string
}

/** Shared YouTube client and the optional analyzer for analyze-video requests. */
export type AnalyzeVideoDependencies = {
  /** Shared API-key client used to read the video length. */
  readonly youtubeClient: youtube_v3.Youtube
  /** Analyzer and model, or null when no Gemini API key is configured. */
  readonly videoAnalysis: VideoAnalysisDependency | null
}

/**
 * Answers a question about one video by analyzing the resolved range with Gemini.
 *
 * @remarks
 * Fails before any YouTube or Gemini request when no Gemini API key is configured. Reads the video
 * length with one videos.list call, then sends one analysis request under the analysis time limit.
 * The videos.list call keeps the YouTube request timeout. Evidence is returned as the analyzer gave
 * it, even outside the analyzed range.
 *
 * @param input - Validated video reference, question, and optional range and sampling settings.
 * @param dependencies - Server-provided YouTube client and the optional analyzer.
 * @param requestSignal - Signal carrying cancellation from the MCP client.
 * @returns A promise resolving to the answer with its evidence, analyzed range, video length, and
 * settings, or to a configuration, input, YouTube, range, analysis, or timeout failure.
 * @throws Rejects with the client's abort reason or an unexpected processing exception.
 */
export const handleAnalyzeVideo = async (
  input: AnalyzeVideoInput,
  { youtubeClient, videoAnalysis }: AnalyzeVideoDependencies,
  requestSignal: AbortSignal,
): Promise<Result<AnalyzeVideoResult>> => {
  if (videoAnalysis === null) {
    return failure(EN.GEMINI_NOT_CONFIGURED)
  }

  const normalized = normalizeVideoId(input.video)
  if (!normalized.ok) {
    return normalized
  }
  const videoId = normalized.data

  const fetched = await fetchVideos(
    { videoIds: [videoId], includeDescription: false, includeTags: false },
    youtubeClient,
    requestSignal,
  )
  if (!fetched.ok) {
    return fetched
  }
  const video = fetched.data.get(videoId)
  if (video === undefined) {
    return failure(EN.VIDEO_UNAVAILABLE)
  }
  if (!video.ok) {
    return video
  }
  const { durationSeconds } = video.data
  if (durationSeconds === null) {
    return failure(EN.VIDEO_DURATION_UNAVAILABLE)
  }

  const range = resolveAnalysisRange(input, durationSeconds)
  if (!range.ok) {
    return range
  }

  const { analyzer, model } = videoAnalysis
  const { question, fps, mediaResolution } = input
  const analysis = await runWithDeadline(
    requestSignal,
    {
      timeoutMs: ANALYSIS_TIMEOUT_MS,
      createTimeoutFailure: (timeoutMs) => failure(EN.GEMINI_TIMEOUT, { params: { timeoutMs } }),
    },
    (signal) =>
      analyzer.analyze(
        {
          videoId,
          range: range.data,
          // Omit unspecified settings so that Gemini applies its own defaults.
          ...(fps === undefined ? {} : { fps }),
          ...(mediaResolution === undefined ? {} : { mediaResolution }),
          question,
          model,
        },
        signal,
      ),
  )
  if (!analysis.ok) {
    return analysis
  }

  const { answer, evidence } = analysis.data
  return success({
    videoId,
    answer,
    evidence: [...evidence],
    analyzedRange: range.data,
    videoDurationSeconds: durationSeconds,
    settings: { fps: fps ?? null, mediaResolution: mediaResolution ?? null, model },
  })
}
