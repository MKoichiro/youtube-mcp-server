import { truncateText } from '#lib/text/truncateText'

// 切出し開始位置が，元の本文の書記素境界にあることを確認する．
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** 字幕本文から切り出した文字列と，同じ区間の本文内で次に読む位置． */
export type TranscriptTextSlice = {
  /** 元の本文をそのまま切り出した文字列． */
  readonly text: string
  /** 元の本文内の UTF-16 オフセット．本文を最後まで返した場合は null． */
  readonly nextTextOffset: number | null
}

/**
 * 字幕本文の指定位置から，指定した書記素数以内の文字列を切り出す．
 *
 * @remarks
 * maxChars は元の本文の書記素数であり，JSON 化後の文字数上限ではない．
 * 本文の空白・改行・文字の表現を保ち，省略記号を追加しない．
 * textOffset が本文の長さと等しい場合は，空文字と nextTextOffset: null を返す．
 * 本文が残っていて maxChars が 0 の場合は，空文字と開始位置を返す．
 * 返却ページの上限判定や partial の付与は，ページ生成処理が担当する．
 *
 * @param text - ページ分割前の，整形済みの本文全体．
 * @param textOffset - 切出し開始位置．元の本文の書記素境界，または末尾を指す UTF-16 オフセット．
 * @param maxChars - 切り出す書記素数の上限．非負の安全な整数．
 * @returns 切り出した本文と，続きがある場合の元の本文内の位置．
 * @throws 開始位置や上限が不正，または開始位置が書記素の途中の場合の RangeError．
 */
export const sliceTranscriptText = (
  text: string,
  textOffset: number,
  maxChars: number,
): TranscriptTextSlice => {
  if (!Number.isSafeInteger(textOffset) || textOffset < 0 || textOffset > text.length) {
    throw new RangeError('Expected a valid UTF-16 offset within the text.')
  }
  if (!Number.isSafeInteger(maxChars) || maxChars < 0) {
    throw new RangeError('Expected a nonnegative safe integer for the character limit.')
  }
  if (
    textOffset < text.length &&
    segmenter.segment(text).containing(textOffset)?.index !== textOffset
  ) {
    throw new RangeError('Expected the text offset to be a grapheme boundary.')
  }

  const result = truncateText(text.slice(textOffset), maxChars)
  return {
    text: result.text,
    nextTextOffset: result.truncated ? textOffset + result.text.length : null,
  }
}
