import { classifyAutomaticCaptionUrl } from '#src/ytDlp/subtitles/classifyAutomaticCaptionUrl'
import type { SubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'
import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

export type { SubtitleInfo }

/**
 * Maps each source subtitle tag to the available formats in their original order.
 *
 * @useDeclaredType
 */
export type SubtitleList = NonNullable<SubtitleInfo['subtitles']>

/**
 * A single format returned by yt-dlp under a subtitle tag.
 *
 * @useDeclaredType
 */
export type SubtitleFormat = SubtitleList[string][number]

/** Candidate for one subtitle tag, preserving the order of its available formats. */
export type SubtitleCandidate = {
  readonly subtitleType: 'manual' | 'automatic'
  readonly tag: string
  readonly language: string | null
  readonly vttFormats: readonly SubtitleFormat[]
}

/**
 * Classifies a subtitle format as original, translated, or unknown.
 * Uploader tracks include translations supplied by the uploader.
 *
 * @param format - Format metadata, including its optional URL.
 * @param subtitleType - Whether the track belongs to the uploader or automatic caption list.
 * @returns A source classification with the original language when known.
 */
const classifyFormat = (
  format: SubtitleFormat,
  subtitleType: SubtitleCandidate['subtitleType'],
) => {
  if (subtitleType === 'automatic') {
    return classifyAutomaticCaptionUrl(format.url)
  }
  const url = format.url ? URL.parse(format.url) : null
  if (url?.origin === 'https://www.youtube.com' && url.pathname === '/api/timedtext') {
    if (url.searchParams.has('tlang')) {
      return classifyAutomaticCaptionUrl(format.url)
    }
    return { kind: 'original' as const, language: url.searchParams.get('lang') || null }
  }
  return { kind: 'original' as const, language: null }
}

/**
 * Builds candidates and tracks ambiguous source tags for one subtitle list.
 *
 * @param list - Formats by source tag, or undefined for an omitted list.
 * @param subtitleType - The source list's track kind.
 * @returns Candidates and unresolved tags in source order, or undefined for an omitted list.
 */
const collectGroup = (
  list: SubtitleList | undefined,
  subtitleType: SubtitleCandidate['subtitleType'],
) => {
  if (list === undefined) {
    return undefined
  }

  const candidates: SubtitleCandidate[] = []
  const unresolvedTags: string[] = []
  for (const [tag, formats] of Object.entries(list)) {
    if (tag === 'live_chat') {
      continue
    }

    const languages = new Set<string>()
    const vttFormats: SubtitleFormat[] = []
    let hasEligibleFormat = false
    let hasUnknown = formats.length === 0
    for (const format of formats) {
      const source = classifyFormat(format, subtitleType)
      if (source.kind === 'unknown') {
        hasUnknown = true
        continue
      }
      if (source.kind === 'translated') {
        continue
      }
      hasEligibleFormat = true
      const language = normalizeSubtitleLanguage(source.language)
      if (language !== null) {
        languages.add(language)
      }
      if (format.ext === 'vtt' && format.url) {
        vttFormats.push(format)
      }
    }

    if (hasEligibleFormat && languages.size <= 1) {
      candidates.push({ subtitleType, tag, language: [...languages][0] ?? null, vttFormats })
    } else if (hasUnknown || languages.size > 1) {
      unresolvedTags.push(tag)
    }
  }
  return { candidates, unresolvedTags }
}

/**
 * Collects candidates by tag in source order from uploader and automatic caption lists.
 *
 * @param info - Subtitle metadata validated by parseSubtitleInfo for one video.
 * @returns Candidates and indeterminate tags for the manual and automatic lists. An absent list yields undefined.
 * An empty vttFormats array means formats exist but none has a confirmed WebVTT URL.
 */
export const collectSubtitleCandidates = (info: SubtitleInfo) => ({
  manual: collectGroup(info.subtitles, 'manual'),
  automatic: collectGroup(info.automatic_captions, 'automatic'),
})
