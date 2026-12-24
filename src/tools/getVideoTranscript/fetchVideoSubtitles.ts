import type { youtube_v3 } from '@googleapis/youtube'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { buildSubtitleList } from '#src/tools/videoSubtitles/buildSubtitleList'
import { fetchSubtitleInventory } from '#src/tools/videoSubtitles/fetchSubtitleInventory'
import { observeSubtitleCommand } from '#src/tools/videoSubtitles/observeSubtitleCommand'
import { runTranscriptStage } from '#src/tools/videoSubtitles/runTranscriptStage'
import { subtitleListFailure } from '#src/tools/videoSubtitles/subtitleListFailure'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { selectSubtitleCandidate } from '#src/ytDlp/subtitles/selectSubtitleCandidate'

import { decideSubtitleSelection } from './decideSubtitleSelection.ts'
import type { SubtitlePreferences } from './schema/subtitlePreferencesSchema.ts'

/** One retrieved subtitle track and its WebVTT contents. */
export type VideoSubtitleResult = {
  readonly status: 'retrieved'
  readonly videoId: string
  readonly language: string | null
  readonly subtitleType: SubtitleCandidate['subtitleType']
  readonly webVtt: string
}

/**
 * Selects one subtitle track and retrieves its entire WebVTT body.
 *
 * @remarks
 * Preparation, listing, and downloading are timed separately. Unconfirmed command cleanup is logged
 * once per stage.
 *
 * @param videoId - Normalized video ID.
 * @param preferences - Canonical initial request languages and optional subtitle kind.
 * @param youtubeClient - Shared client for the default audio language lookup.
 * @param signal - Cancellation and deadline signal shared by all stages.
 * @param checkDeadline - Synchronous deadline check shared with inventory and page processing.
 * @param knownAudioLanguage - Known default audio language. Null means confirmed absent. Omit to
 * allow a lookup.
 * @returns Separate promises for the acquisition result and cleanup. Expected preparation,
 * availability, selection, lookup, or download failures are returned as results. Cleanup is
 * undefined for stages that never started. Only a no-match failure carries the complete public list.
 * @throws Throws an existing abort reason synchronously. Later cancellation and unexpected retrieval
 * exceptions reject the result promise.
 */
export const fetchVideoSubtitles = (
  videoId: string,
  preferences: SubtitlePreferences,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
  checkDeadline: () => void,
  knownAudioLanguage?: string | null,
) => {
  const inventory = fetchSubtitleInventory(videoId, signal, checkDeadline)
  let downloadCleanup: ReturnType<typeof fetchSelectedWebVtt>['cleanup'] | undefined

  /**
   * Selects a track from this request's inventory and downloads its WebVTT body.
   *
   * @returns A promise resolving to the selected track and text or a classified acquisition failure.
   * @throws Rejects with the signal's reason on cancellation or an unexpected acquisition exception.
   */
  const acquire = async () => {
    const listed = await inventory.result
    checkDeadline()
    if (!listed.ok) {
      return listed
    }
    const { binaryPath, info } = listed.data
    const selection = decideSubtitleSelection(
      listed.data,
      preferences,
      knownAudioLanguage,
      checkDeadline,
    )
    let audioLanguage: string | null
    switch (selection.status) {
      case 'no-subtitles':
        return failure(EN.TRANSCRIPT_NO_SUBTITLES)
      case 'no-match':
        return failure(
          new AppError(EN.TRANSCRIPT_NO_MATCHING_SUBTITLES),
          buildSubtitleList(selection.groups),
        )
      case 'needs-audio-language': {
        checkDeadline()
        const lookup = await fetchDefaultAudioLanguage(videoId, youtubeClient, signal)
        checkDeadline()
        if (!lookup.ok) {
          return lookup
        }
        audioLanguage = lookup.data
        break
      }
      case 'candidates':
        audioLanguage = selection.audioLanguage
        break
      default:
        return subtitleListFailure(selection)
    }

    const candidate = selectSubtitleCandidate(selection.candidates, audioLanguage)
    checkDeadline()
    const downloadResult = await runTranscriptStage('download', signal, () => {
      const download = observeSubtitleCommand(
        'download',
        fetchSelectedWebVtt(binaryPath, info, candidate, signal),
      )
      downloadCleanup = download.cleanup
      return download.result
    })
    if (!downloadResult.ok) {
      return downloadResult
    }
    return success<VideoSubtitleResult>({
      status: 'retrieved',
      videoId,
      language: candidate.language,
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
  const collectCleanup = async () => ({
    list: await inventory.cleanup,
    download: await downloadCleanup,
  })
  const result = acquire().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(collectCleanup, collectCleanup) }
}
