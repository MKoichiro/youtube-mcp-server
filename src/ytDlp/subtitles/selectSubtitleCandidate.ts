import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { type LanguageCode, readLanguageCode } from '#src/ytDlp/subtitles/subtitleLanguage'

// 小さい値を優先する．音声言語が不明なら，既知の字幕言語はすべて同順位になる．
const languageRank = (subtitle: LanguageCode | null, audio: LanguageCode | null): number => {
  if (subtitle === null) {
    return 3
  }
  if (subtitle.full === audio?.full) {
    return 0
  }
  return subtitle.primary === audio?.primary ? 1 : 2
}

const compareText = (left: string, right: string): number => {
  if (left === right) {
    return 0
  }
  return left < right ? -1 : 1
}

/**
 * 優先する種類に絞った候補から，音声言語と同順位の規則に従って字幕を 1 件選ぶ．
 *
 * @remarks
 * 完全一致，基本言語の一致，その他の既知言語，言語不明の順に優先する．
 * 同順位は正規化した言語コード，取得元タグ，元の一覧順で決める．
 *
 * @param candidates - assessSubtitleAvailability が元の一覧順で返した，同じ種類の候補．
 * @param defaultAudioLanguage - 動画の既定音声言語．未提供なら null．
 * @returns 選んだ元の候補．言語の表記，取得元タグ，WebVTT 形式の配列を保持する．
 * @throws 候補が空なら RangeError．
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

  // 比較結果が 0 なら，安定ソートによって元の一覧で先にあった候補を優先する．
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
