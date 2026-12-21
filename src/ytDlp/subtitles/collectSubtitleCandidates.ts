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

/**
 * Download eligibility for a confirmed track, independent of language and source tag.
 *
 * @inline
 */
type SubtitleDownload =
  | { readonly status: 'candidate'; readonly unavailableReason: null }
  | {
      readonly status: 'unavailable'
      readonly unavailableReason: 'noSupportedFormat' | 'missingDownloadUrl'
    }

/** A confirmed subtitle tag, including tracks that cannot be downloaded. */
export type SubtitleCandidate = {
  readonly subtitleType: 'manual' | 'automatic'
  readonly tag: string
  readonly language: string | null
  /** All eligible WebVTT formats, including those without a URL. */
  readonly vttFormatCount: number
  /** Only eligible WebVTT formats with a URL, in source order. */
  readonly vttFormats: readonly SubtitleFormat[]
  readonly download: SubtitleDownload
}

/** Confirmed tracks and unresolved tags from one present subtitle dictionary. */
export type SubtitleGroup = {
  readonly candidates: readonly SubtitleCandidate[]
  readonly unresolvedTags: readonly string[]
}

/**
 * Determines download eligibility once for both selection and public listing.
 *
 * @param vttFormatCount - Number of confirmed WebVTT formats, with or without a URL.
 * @param vttFormats - Confirmed WebVTT formats with a URL.
 * @returns A candidate with no failure reason, or the reason this track cannot be downloaded.
 */
const classifyDownload = (
  vttFormatCount: number,
  vttFormats: readonly SubtitleFormat[],
): SubtitleDownload => {
  if (vttFormats.length > 0) {
    return { status: 'candidate', unavailableReason: null }
  }
  return {
    status: 'unavailable',
    unavailableReason: vttFormatCount === 0 ? 'noSupportedFormat' : 'missingDownloadUrl',
  }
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
 * @param checkDeadline - Optional synchronous check for cancellation or deadline expiry.
 * @returns Candidates and unresolved tags in source order, or undefined for an omitted list.
 * @throws Propagates a deadline or cancellation exception from checkDeadline.
 */
const collectGroup = (
  list: SubtitleList | undefined,
  subtitleType: SubtitleCandidate['subtitleType'],
  checkDeadline?: () => void,
): SubtitleGroup | undefined => {
  if (list === undefined) {
    return undefined
  }

  const candidates: SubtitleCandidate[] = []
  const unresolvedTags: string[] = []
  for (const [tag, formats] of Object.entries(list)) {
    checkDeadline?.()
    if (tag === 'live_chat') {
      continue
    }

    const languages = new Set<string>()
    let vttFormatCount = 0
    const vttFormats: SubtitleFormat[] = []
    let hasEligibleFormat = false
    let hasUnknown = formats.length === 0
    for (const format of formats) {
      checkDeadline?.()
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
      if (format.ext === 'vtt') {
        vttFormatCount++
        if (format.url) {
          vttFormats.push(format)
        }
      }
    }

    if (hasEligibleFormat && languages.size <= 1) {
      candidates.push({
        subtitleType,
        tag,
        language: [...languages][0] ?? null,
        vttFormatCount,
        vttFormats,
        download: classifyDownload(vttFormatCount, vttFormats),
      })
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
 * @param checkDeadline - Optional synchronous check for cancellation or deadline expiry.
 * @returns Candidates and indeterminate tags for the manual and automatic lists. An absent list yields undefined.
 * The download status distinguishes missing WebVTT formats from WebVTT formats with no URL.
 * @throws Propagates a deadline or cancellation exception from checkDeadline.
 */
export const collectSubtitleCandidates = (info: SubtitleInfo, checkDeadline?: () => void) => ({
  manual: collectGroup(info.subtitles, 'manual', checkDeadline),
  automatic: collectGroup(info.automatic_captions, 'automatic', checkDeadline),
})

/**
 * Both source groups, with undefined for each omitted dictionary.
 *
 * @useDeclaredType
 */
export type SubtitleGroups = ReturnType<typeof collectSubtitleCandidates>
