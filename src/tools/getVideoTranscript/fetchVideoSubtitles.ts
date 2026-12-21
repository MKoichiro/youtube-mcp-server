import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { YtDlpOutputLimitError } from '#src/ytDlp/process/observeYtDlpProcess'
import { assessSubtitleAvailability } from '#src/ytDlp/subtitles/assessSubtitleAvailability'
import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import { selectSubtitleCandidate } from '#src/ytDlp/subtitles/selectSubtitleCandidate'
import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

import { runTranscriptStage } from './runTranscriptStage.ts'

/** One retrieved subtitle track and its WebVTT contents. */
export type VideoSubtitleResult = {
  readonly status: 'retrieved'
  readonly videoId: string
  readonly language: string | null
  readonly subtitleType: SubtitleCandidate['subtitleType']
  readonly webVtt: string
}

/**
 * Checks whether track selection needs an audio language lookup.
 *
 * @param candidates - Subtitle tracks available for selection.
 * @returns True if the tracks have more than one distinct known language after normalization.
 */
const hasMultipleSubtitleLanguages = (candidates: readonly SubtitleCandidate[]): boolean => {
  const languages = new Set(candidates.map(({ language }) => normalizeSubtitleLanguage(language)))
  languages.delete(null)
  return languages.size > 1
}

/**
 * Maps an output limit exception to the public failure for the current stage.
 *
 * @param stage - Command stage that exceeded its limit.
 * @param cause - Exception from the command.
 * @returns A failure naming the stage, stream, and byte limit.
 * @throws Rethrows causes other than the output limit exception.
 */
const mapSubtitleCommandFailure = (stage: 'list' | 'download', cause: unknown) => {
  if (!(cause instanceof YtDlpOutputLimitError)) {
    throw cause
  }
  return failure(EN.TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE, {
    params: { stage, stream: cause.stream, limitBytes: cause.limitBytes },
    cause,
  })
}

/**
 * Logs a warning for unconfirmed cleanup and preserves the original state.
 *
 * @param stage - Command stage that initiated cleanup.
 * @param state - Completion state for that stage.
 * @returns The supplied completion state.
 */
const reportCleanup = <T extends { readonly status: 'closed' | 'unconfirmed' }>(
  stage: 'list' | 'download',
  state: T,
): T => {
  if (state.status === 'unconfirmed') {
    logger.warn('transcript.cleanup.unconfirmed', { params: { stage } })
  }
  return state
}

/**
 * Selects one subtitle track and retrieves its entire WebVTT body.
 *
 * @remarks
 * Preparation, listing, and downloading are timed separately. Unconfirmed command cleanup is logged
 * once per stage.
 *
 * @param videoId - Normalized video ID.
 * @param youtubeClient - Shared client for the default audio language lookup.
 * @param signal - Cancellation and deadline signal shared by all stages.
 * @param knownAudioLanguage - Known default audio language. Null means confirmed absent. Omit to
 * allow a lookup.
 * @returns Separate promises for the acquisition result and cleanup. Expected preparation,
 * availability, selection, lookup, or download failures are returned as results. Cleanup is
 * undefined for stages that never started.
 * @throws Throws an existing abort reason synchronously. Later cancellation and unexpected retrieval
 * exceptions reject the result promise.
 */
export const fetchVideoSubtitles = (
  videoId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
  knownAudioLanguage?: string | null,
) => {
  signal.throwIfAborted()
  let listCleanup: ReturnType<typeof fetchSubtitleInfo>['cleanup'] | undefined
  let downloadCleanup: ReturnType<typeof fetchSelectedWebVtt>['cleanup'] | undefined

  /**
   * Prepares the binary, lists the tracks, and downloads the selected WebVTT body.
   *
   * @returns A promise resolving to the selected track and text or a classified acquisition failure.
   * @throws Rejects with the signal's reason on cancellation or an unexpected acquisition exception.
   */
  const acquire = async (): Promise<Result<VideoSubtitleResult>> => {
    const prepared = await runTranscriptStage('prepare', signal, () => prepareBinary(signal))
    signal.throwIfAborted()
    if (!prepared.ok) {
      return prepared
    }
    const binaryPath = prepared.data

    const listResult = await runTranscriptStage('list', signal, () => {
      const list = fetchSubtitleInfo(binaryPath, videoId, signal)
      listCleanup = list.cleanup.then((state) => reportCleanup('list', state))
      return list.result.catch((cause: unknown) => mapSubtitleCommandFailure('list', cause))
    })
    signal.throwIfAborted()
    if (!listResult.ok) {
      return listResult
    }
    const info = listResult.data
    const availability = assessSubtitleAvailability(info)
    switch (availability.status) {
      case 'live':
      case 'upcoming':
        return failure(EN.TRANSCRIPT_STREAM_UNAVAILABLE, { params: { state: availability.status } })
      case 'unknown-live-status':
        return failure(EN.TRANSCRIPT_LIVE_STATUS_UNKNOWN)
      case 'archive-processing':
        return failure(EN.TRANSCRIPT_ARCHIVE_PROCESSING)
      case 'no-subtitles':
        return failure(EN.TRANSCRIPT_NO_SUBTITLES)
      case 'missing-list':
        return failure(EN.TRANSCRIPT_LIST_MISSING, {
          params: { subtitleType: availability.subtitleType },
        })
      case 'unresolved-tags':
        return failure(EN.TRANSCRIPT_CANDIDATES_UNRESOLVED, {
          params: { subtitleType: availability.subtitleType },
        })
      case 'candidates':
        break
    }

    const { candidates } = availability
    let audioLanguage = knownAudioLanguage ?? null
    if (knownAudioLanguage === undefined && hasMultipleSubtitleLanguages(candidates)) {
      const lookup = await fetchDefaultAudioLanguage(videoId, youtubeClient, signal)
      signal.throwIfAborted()
      if (!lookup.ok) {
        return lookup
      }
      audioLanguage = lookup.data
    }

    const candidate = selectSubtitleCandidate(candidates, audioLanguage)
    if (candidate.download.status === 'unavailable') {
      return failure(EN.TRANSCRIPT_WEBVTT_UNAVAILABLE)
    }

    const downloadResult = await runTranscriptStage('download', signal, () => {
      const download = fetchSelectedWebVtt(binaryPath, info, candidate, signal)
      downloadCleanup = download.cleanup.then((state) => reportCleanup('download', state))
      return download.result.catch((cause: unknown) => mapSubtitleCommandFailure('download', cause))
    })
    if (!downloadResult.ok) {
      return downloadResult
    }
    return success({
      status: 'retrieved',
      videoId,
      language: normalizeSubtitleLanguage(candidate.language),
      subtitleType: candidate.subtitleType,
      webVtt: downloadResult.data,
    })
  }

  /**
   * Collects cleanup outcomes for the commands actually started.
   *
   * @returns A promise resolving to both stage outcomes, with undefined for a stage that never
   * started.
   */
  const collectCleanup = async () => ({ list: await listCleanup, download: await downloadCleanup })
  const result = acquire().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(collectCleanup, collectCleanup) }
}
