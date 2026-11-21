import type { TranscriptPage, TranscriptPageSegment } from './transcriptPage.ts'

// 既存の truncateText と同じロケール・書記素の単位を使う．
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** 書記素の走査中に期限を確認する間隔．単位は書記素数． */
const DEADLINE_CHECK_INTERVAL = 1_024

/**
 * 返却用のページまたは区間を JSON にし，上限超過を判断できるところまで文字数を数える．
 *
 * @remarks
 * 上限以内なら正確な書記素数，上限を超えたら maxChars + 1 を返す．
 * 超過を確認した後は残りの書記素を走査しない．JSON の文字列化は全体に対して行う．
 * 項目名，引用符，エスケープ，部分エラー，渡されたページの nextCursor も計数に含む．
 * 元の本文の文字数，UTF-16 の長さ，UTF-8 のバイト数とは区別する．
 *
 * @param value - 実際に返す形に組み立てたページ，または区間・断片．
 * @param maxChars - 確認する文字数上限．非負の安全な整数．
 * @param checkDeadline - 字幕要求が期限切れまたは中止済みなら，その理由を投げる関数．省略時はこの検査を行わない．
 * @returns 上限以内の正確な文字数，または超過を表す maxChars + 1．
 * @throws maxChars が非負の安全な整数でない場合の RangeError．checkDeadline が投げた理由もそのまま伝える．
 */
export const countTranscriptJsonCharacters = (
  value: TranscriptPage | TranscriptPageSegment,
  maxChars: number,
  checkDeadline?: () => void,
): number => {
  if (!Number.isSafeInteger(maxChars) || maxChars < 0) {
    throw new RangeError('Expected a nonnegative safe integer for the character limit.')
  }

  checkDeadline?.()
  const iterator = segmenter.segment(JSON.stringify(value))[Symbol.iterator]()
  let charCount = 0

  while (charCount <= maxChars) {
    if (charCount % DEADLINE_CHECK_INTERVAL === 0) {
      checkDeadline?.()
    }
    if (iterator.next().done) {
      break
    }
    charCount += 1
  }

  checkDeadline?.()
  return charCount
}
