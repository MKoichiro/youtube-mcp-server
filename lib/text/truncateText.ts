/** 書記素クラスタの境界を調べる．実行環境の既定ロケールに依存しないよう，`en` に固定する． */
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** {@link truncateText} の結果． */
export type TruncatedText = {
  /** 元の文字列の接頭部分．短縮していなければ元の文字列全体． */
  readonly text: string
  /** 文字列を実際に短くした場合に true． */
  readonly truncated: boolean
}

/**
 * 文字列を，先頭から指定した文字数以内に切り詰める．
 *
 * @remarks
 * 文字数は `Intl.Segmenter` の書記素クラスタ，すなわち見た目の一文字に近い単位で数える．
 * 結合文字や複数の符号位置で構成する絵文字を途中で切らない．
 * 空白と改行も数え，CRLF は 1 文字とする．UTF-16 単位やバイト数の上限ではない．
 *
 * 上限の次の文字が存在した場合だけ `truncated` を true にする．
 * 元の文字列の接頭部分を返し，trim，Unicode 正規化，改行変換，省略記号の追加は行わない．
 * 上限の次の文字が見つかった時点で走査を終え，上限に比例した配列を確保しない．
 * 上限が 0 の場合，空でない文字列は空文字列と true になる．
 *
 * `maxChars` は検証せず，全文指定などの特別な値も扱わない．
 *
 * @param text - 切り詰める文字列．
 * @param maxChars - 残す文字数の上限．非負整数を渡す．
 * @returns 切り詰めた文字列と，短縮の有無．
 *
 * @example
 * ```ts
 * truncateText('あいうえお', 3) // => { text: 'あいう', truncated: true }
 * ```
 */
export const truncateText = (text: string, maxChars: number): TruncatedText => {
  let charCount = 0
  for (const { index } of segmenter.segment(text)) {
    // 上限の次の文字が見つかったら，その手前までを返す．
    if (charCount === maxChars) {
      return { text: text.slice(0, index), truncated: true }
    }
    charCount += 1
  }

  return { text, truncated: false }
}
