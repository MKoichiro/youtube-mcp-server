import {
  collectSubtitleCandidates,
  type SubtitleCandidate,
  type SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'

/** Candidates for language ranking, or the reason subtitle selection cannot proceed. */
export type SubtitleAvailability =
  | { readonly status: 'candidates'; readonly candidates: readonly SubtitleCandidate[] }
  | { readonly status: 'live' | 'upcoming' | 'unknown-live-status' }
  | { readonly status: 'no-subtitles' | 'archive-processing' }
  | { readonly status: 'missing-list'; readonly subtitleType: SubtitleCandidate['subtitleType'] }
  | {
      readonly status: 'unresolved-tags'
      readonly subtitleType: SubtitleCandidate['subtitleType']
      readonly tags: readonly string[]
    }

/**
 * Checks stream status and returns candidates of the preferred kind when language selection can proceed.
 *
 * @param info - Validated subtitle metadata from the result of fetchSubtitleInfo.
 * @returns Candidates with uploader subtitles preferred, or a reason determined from stream status or track metadata.
 * Candidates can lack a WebVTT URL. The download step checks the selected track for a usable format.
 */
export const assessSubtitleAvailability = (info: SubtitleInfo): SubtitleAvailability => {
  const { live_status: liveStatus, is_live: isLive } = info
  if (liveStatus === 'is_live' || isLive === true) {
    if (isLive === false || (liveStatus != null && liveStatus !== 'is_live')) {
      return { status: 'unknown-live-status' }
    }
    return { status: 'live' }
  }
  if (liveStatus === 'is_upcoming') {
    return { status: 'upcoming' }
  }
  if (liveStatus !== 'not_live' && liveStatus !== 'was_live' && liveStatus !== 'post_live') {
    return { status: 'unknown-live-status' }
  }

  const groups = collectSubtitleCandidates(info)
  for (const subtitleType of ['manual', 'automatic'] as const) {
    const group = groups[subtitleType]
    if (group === undefined) {
      return { status: 'missing-list', subtitleType }
    }
    // If definite candidates exist for this kind, pass only those to language selection.
    if (group.candidates.length > 0) {
      return { status: 'candidates', candidates: group.candidates }
    }
    if (group.unresolvedTags.length > 0) {
      return { status: 'unresolved-tags', subtitleType, tags: group.unresolvedTags }
    }
  }

  // An empty list during post_live processing may change once the recording is ready.
  return { status: liveStatus === 'post_live' ? 'archive-processing' : 'no-subtitles' }
}
