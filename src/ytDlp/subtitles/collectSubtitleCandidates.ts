import { classifyAutomaticCaptionUrl } from '#src/ytDlp/subtitles/classifyAutomaticCaptionUrl'
import type { parseSubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'
import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

/** 一覧 JSON の検証後に残る動画情報． */
export type SubtitleInfo = ReturnType<typeof parseSubtitleInfo>

/** 取得元の字幕タグに，そのタグで提供される形式の配列を対応付けた一覧． */
export type SubtitleList = NonNullable<SubtitleInfo['subtitles']>

/** yt-dlp が字幕タグの下に返した形式 1 件． */
export type SubtitleFormat = SubtitleList[string][number]

/** 同じ字幕タグに属する候補．形式の配列は元の順序を保つ． */
export type SubtitleCandidate = {
  readonly subtitleType: 'manual' | 'automatic'
  readonly tag: string
  readonly language: string | null
  readonly vttFormats: readonly SubtitleFormat[]
}

// 投稿者側のタグには，投稿者が翻訳して登録した字幕も含まれる．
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
 * 投稿者側と自動生成側の一覧から，タグ単位の候補を元の順序で集める．
 *
 * @param info - parseSubtitleInfo が検証した動画 1 本の字幕情報．
 * @returns manual と automatic の各一覧に候補と判定保留のタグを返す．入力にない一覧の値は undefined．
 * 候補の vttFormats が空なら，対象の字幕形式はあるが，URL 付きの WebVTT 形式を確認できていない．
 */
export const collectSubtitleCandidates = (info: SubtitleInfo) => ({
  manual: collectGroup(info.subtitles, 'manual'),
  automatic: collectGroup(info.automatic_captions, 'automatic'),
})
