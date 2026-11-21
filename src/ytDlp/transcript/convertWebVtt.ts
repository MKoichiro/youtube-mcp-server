import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { formatWebVttCueText } from '#src/ytDlp/transcript/formatWebVttCueText'
import { parseWebVttCues } from '#src/ytDlp/transcript/parseWebVttCues'
import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

/**
 * WebVTT 全文を，ファイルに現れる順に返却用の字幕へ変換する．
 *
 * @param webVtt - 取得した WebVTT 全文．
 * @param checkDeadline - 字幕要求が期限切れまたは中止済みなら，その理由を投げる関数．省略時はこの検査を行わない．
 * @returns 成功時は区間順の字幕配列．区間が 0 件なら空配列を返す．
 * 署名またはブロックの構造が不正な場合は，文書全体の失敗 Result を返す．
 * @throws checkDeadline が投げた理由や，解析・本文整形で生じた想定外の例外をそのまま伝える．
 */
export const convertWebVtt = (
  webVtt: string,
  checkDeadline?: () => void,
): Result<TranscriptSegment[]> => {
  checkDeadline?.()
  const segments: TranscriptSegment[] = []

  for (const cue of parseWebVttCues(webVtt)) {
    checkDeadline?.()
    if (!cue.ok) {
      return cue
    }
    const { startSeconds, endSeconds, rawText, timingErrors } = cue.data
    // 時刻が不正な区間でも，読み取れた本文を保持する．
    const text = formatWebVttCueText(rawText)
    checkDeadline?.()

    // 逆転した時刻など，数値を両方読めても理由が記録されている場合がある．
    if (startSeconds !== null && endSeconds !== null && timingErrors.length === 0) {
      segments.push({ startSeconds, endSeconds, text })
    } else {
      segments.push({ startSeconds, endSeconds, text, error: { message: timingErrors.join(' ') } })
    }
  }

  checkDeadline?.()
  return success(segments)
}
