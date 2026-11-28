import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { type LanguageCode, readLanguageCode } from '#src/ytDlp/subtitles/subtitleLanguage'

/**
 * Lower values take precedence. When the audio language is unknown, all known languages rank equally.
 *
 * @param subtitle - Normalized subtitle language, or null if unknown.
 * @param audio - Normalized audio language, or null if unknown.
 * @returns A rank from zero for an exact match to three for unknown subtitle language.
 */
const languageRank = (subtitle: LanguageCode | null, audio: LanguageCode | null): number => {
  if (subtitle === null) {
    return 3
  }
  if (subtitle.full === audio?.full) {
    return 0
  }
  return subtitle.primary === audio?.primary ? 1 : 2
}

/**
 * Orders two strings by UTF-16 code units for deterministic tie breaking.
 *
 * @param left - First string.
 * @param right - Second string.
 * @returns Minus one, zero, or one according to the strings' relative order.
 */
const compareText = (left: string, right: string): number => {
  if (left === right) {
    return 0
  }
  return left < right ? -1 : 1
}

/**
 * Selects one candidate of the preferred kind using the audio language and deterministic tie breakers.
 *
 * @remarks
 * Prefers an exact match, then a primary language match, another known language, and finally an unknown language.
 * Breaks ties by normalized language code, source tag, and original order.
 *
 * @param candidates - Candidates of one kind returned in source order by assessSubtitleAvailability.
 * @param defaultAudioLanguage - Default audio language of the video, or null if unavailable.
 * @returns The original candidate, retaining its language, source tag, and WebVTT formats.
 * @throws A RangeError if the candidate list is empty.
 */
export const selectSubtitleCandidate = (
  candidates: readonly SubtitleCandidate[],
  defaultAudioLanguage: string | null,
): SubtitleCandidate => {
  const audio = readLanguageCode(defaultAudioLanguage)
  const ranked = candidates.map((candidate) => {
    const language = readLanguageCode(candidate.language)
    return { candidate, rank: languageRank(language, audio), code: language?.full ?? '' }
  })

  // A zero comparison preserves source order through stable sorting.
  ranked.sort(
    (left, right) =>
      left.rank - right.rank ||
      compareText(left.code, right.code) ||
      compareText(left.candidate.tag, right.candidate.tag),
  )
  const selected = ranked[0]
  if (selected === undefined) {
    throw new RangeError('At least one subtitle candidate is required')
  }
  return selected.candidate
}
