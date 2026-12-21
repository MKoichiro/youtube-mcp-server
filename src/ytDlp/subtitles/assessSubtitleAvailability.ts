import type {
  SubtitleCandidate,
  SubtitleGroups,
  SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'

/** Candidates for language ranking, or the reason subtitle selection cannot proceed. */
export type SubtitleAvailability =
  | { readonly status: 'candidates'; readonly candidates: readonly SubtitleCandidate[] }
  | { readonly status: 'no-subtitles' | 'archive-processing' }
  | { readonly status: 'missing-list'; readonly subtitleType: SubtitleCandidate['subtitleType'] }
  | {
      readonly status: 'unresolved-tags'
      readonly subtitleType: SubtitleCandidate['subtitleType']
      readonly tags: readonly string[]
    }

/**
 * Applies the existing uploader-first transcript policy to previously classified tracks.
 *
 * @param groups - Both source groups returned by collectSubtitleCandidates.
 * @param liveStatus - Stream status already checked by checkSubtitleStream.
 * @returns Candidates of the preferred kind, or the first reason selection cannot proceed.
 * This policy checks for a WebVTT URL only after selection.
 */
export const assessSubtitleAvailability = (
  groups: SubtitleGroups,
  liveStatus: SubtitleInfo['live_status'],
): SubtitleAvailability => {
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
