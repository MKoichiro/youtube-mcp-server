import type { SubtitleInventory } from '#src/tools/videoSubtitles/fetchSubtitleInventory'
import {
  collectSubtitleCandidates,
  type SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'

/**
 * Classifies fixture tracks as the listing stage would do for a single request.
 *
 * @param info - Validated subtitle metadata.
 * @param gaps - Final warning classification, defaulting to no gaps.
 * @returns A classified inventory retaining the original per-tag order.
 */
export const createSubtitleInventory = (
  info: SubtitleInfo,
  gaps: SubtitleInventory['gaps'] = 'none',
): SubtitleInventory => ({
  binaryPath: '/cache/yt-dlp',
  info,
  groups: collectSubtitleCandidates(info),
  gaps,
})
