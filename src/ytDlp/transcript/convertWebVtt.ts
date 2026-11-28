import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { formatWebVttCueText } from '#src/ytDlp/transcript/formatWebVttCueText'
import { parseWebVttCues } from '#src/ytDlp/transcript/parseWebVttCues'
import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

/**
 * Converts a WebVTT document into transcript segments in source order.
 *
 * @param webVtt - Complete WebVTT source text.
 * @param checkDeadline - Optional function that throws the reason if the request expired or was cancelled.
 * @returns An array of segments in source order, empty if the document has no cues.
 * An invalid signature or block structure yields a failure for the whole document.
 * @throws Propagates exceptions from checkDeadline, parsing, or cue text formatting.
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
    // Preserve decoded text even if the cue timing is invalid.
    const text = formatWebVttCueText(rawText)
    checkDeadline?.()

    // A timing error can exist even with two numeric timestamps, for example if they are reversed.
    if (startSeconds !== null && endSeconds !== null && timingErrors.length === 0) {
      segments.push({ startSeconds, endSeconds, text })
    } else {
      segments.push({ startSeconds, endSeconds, text, error: { message: timingErrors.join(' ') } })
    }
  }

  checkDeadline?.()
  return success(segments)
}
