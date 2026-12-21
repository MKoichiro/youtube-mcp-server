import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { SubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'

/**
 * Checks whether the video's stream state allows subtitle classification.
 *
 * @remarks
 * A post-live recording may already have subtitles. Only a complete, empty inventory
 * can establish that its captions are still being processed.
 *
 * @param info - Validated video metadata returned by the list command.
 * @returns Success for a normal video or recording, a stream failure for a live or upcoming
 * broadcast, or an unknown-state failure for absent, inconsistent or unrecognized indicators.
 */
export const checkSubtitleStream = (info: SubtitleInfo): Result<void> => {
  const { live_status: liveStatus, is_live: isLive } = info
  if (liveStatus === 'is_live' || isLive === true) {
    if (isLive === false || (liveStatus != null && liveStatus !== 'is_live')) {
      return failure(EN.TRANSCRIPT_LIVE_STATUS_UNKNOWN)
    }
    return failure(EN.TRANSCRIPT_STREAM_UNAVAILABLE, { params: { state: 'live' } })
  }
  if (liveStatus === 'is_upcoming') {
    return failure(EN.TRANSCRIPT_STREAM_UNAVAILABLE, { params: { state: 'upcoming' } })
  }
  if (liveStatus !== 'not_live' && liveStatus !== 'was_live' && liveStatus !== 'post_live') {
    return failure(EN.TRANSCRIPT_LIVE_STATUS_UNKNOWN)
  }
  return success(undefined)
}
