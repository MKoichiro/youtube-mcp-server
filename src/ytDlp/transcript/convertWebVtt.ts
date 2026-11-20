import { formatWebVttCueText } from '#src/ytDlp/transcript/formatWebVttCueText'
import { parseWebVttCues } from '#src/ytDlp/transcript/parseWebVttCues'
import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

/**
 * WebVTT 全文を，ファイルに現れる順に返却用の字幕へ変換する．
 *
 * @param webVtt - 取得した WebVTT 全文．
 * @returns 識別できた表示区間ごとの変換結果．区間が 0 件なら空配列．
 * @throws ヘッダーまたは表示区間の構造を識別できなかった場合のエラー．
 */
export const convertWebVtt = (webVtt: string): TranscriptSegment[] => {
  const segments: TranscriptSegment[] = []

  for (const { startSeconds, endSeconds, rawText, timingErrors } of parseWebVttCues(webVtt)) {
    let text: string | null = null
    let errors = timingErrors

    // 時刻にエラーがあっても本文を変換する．本文だけが失敗した場合は時刻を残す．
    try {
      text = formatWebVttCueText(rawText)
    } catch {
      errors = [...timingErrors, 'Could not convert the cue text.']
    }

    // 逆転した時刻など，数値を両方読めても理由が記録されている場合がある．
    if (startSeconds !== null && endSeconds !== null && text !== null && errors.length === 0) {
      segments.push({ startSeconds, endSeconds, text })
    } else {
      segments.push({ startSeconds, endSeconds, text, error: { message: errors.join(' ') } })
    }
  }

  return segments
}
