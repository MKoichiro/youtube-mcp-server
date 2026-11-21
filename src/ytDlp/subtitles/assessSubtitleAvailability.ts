import {
  collectSubtitleCandidates,
  type SubtitleCandidate,
  type SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'

/** 言語の順位付けに渡す候補，または字幕選択に進めない理由． */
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
 * 動画 1 本の配信状態を確認し，字幕の言語選択に進める場合は優先する種類の候補を返す．
 *
 * @param info - fetchSubtitleInfo の result から得た，検証済みの字幕一覧情報．
 * @returns 投稿者字幕を優先した候補，または配信状態・一覧情報から分かる停止理由．
 * candidates には URL 付きの WebVTT がない候補も含む．取得可否は字幕を選んだ後に確認する．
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
    // 同じ種類に確定候補があれば，その候補だけを言語選択へ渡す．
    if (group.candidates.length > 0) {
      return { status: 'candidates', candidates: group.candidates }
    }
    if (group.unresolvedTags.length > 0) {
      return { status: 'unresolved-tags', subtitleType, tags: group.unresolvedTags }
    }
  }

  // post_live では録画の処理が続いている．現時点の空一覧を録画処理完了後の結果として返さない．
  return { status: liveStatus === 'post_live' ? 'archive-processing' : 'no-subtitles' }
}
