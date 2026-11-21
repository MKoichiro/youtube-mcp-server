import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { formatWebVttCueText } from '#src/ytDlp/transcript/formatWebVttCueText'
import { parseWebVttCues } from '#src/ytDlp/transcript/parseWebVttCues'
import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

/**
 * WebVTT 全文を，ファイルに現れる順に返却用の字幕へ変換する．
 *
 * @param webVtt - 取得した WebVTT 全文．
 * @returns 成功時は区間順の字幕配列．区間が 0 件なら空配列を返す．
 * 署名またはブロックの構造が不正な場合は，文書全体の失敗 Result を返す．
 * @throws 解析や本文の整形中に生じた想定外の例外をそのまま伝える．
 */
export const convertWebVtt = (webVtt: string): Result<TranscriptSegment[]> => {
  const segments: TranscriptSegment[] = []

  for (const cue of parseWebVttCues(webVtt)) {
    if (!cue.ok) {
      return cue
    }
    const { startSeconds, endSeconds, rawText, timingErrors } = cue.data
    // 時刻が不正な区間でも，読み取れた本文を保持する．
    const text = formatWebVttCueText(rawText)

    // 逆転した時刻など，数値を両方読めても理由が記録されている場合がある．
    if (startSeconds !== null && endSeconds !== null && timingErrors.length === 0) {
      segments.push({ startSeconds, endSeconds, text })
    } else {
      segments.push({ startSeconds, endSeconds, text, error: { message: timingErrors.join(' ') } })
    }
  }

  return success(segments)
}
