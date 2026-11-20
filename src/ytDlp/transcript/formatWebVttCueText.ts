import { decodeHTML } from 'entities/decode'

// WebVTT の字幕本文で，入れ子関係を追跡するタグ名．
// c はクラス指定，i・b・u はそれぞれ斜体・太字・下線を表す．
// ruby はルビ全体，rt はその読み，v は話者，lang は言語を表す．
const spanNames = new Set(['c', 'i', 'b', 'u', 'ruby', 'rt', 'v', 'lang'])

// WebVTT は話者名の ASCII 空白をまとめる．本文やノーブレークスペースはそのまま残す．
const readVoiceName = (annotation: string): string =>
  decodeHTML(annotation)
    .replace(/[\t\n\f\r ]+/gu, ' ')
    .replace(/^ | $/gu, '')

/**
 * WebVTT の表示区間 1 件の本文を，返却用の文字列に変換する．
 *
 * @param rawText - parseWebVttCues が取り出した，改行を LF にそろえた本文．
 * @returns 話者名とルビを含む本文．表示用の装飾と区間内部の時刻を除く．
 */
export const formatWebVttCueText = (rawText: string): string => {
  const openSpans: string[] = []
  const output: string[] = []

  const closeSpan = (): void => {
    if (openSpans.pop() === 'rt') {
      output.push('）')
    }
  }

  let position = 0
  while (position < rawText.length) {
    // 元の文字列でタグを区別してから，文字部分だけの参照を一度復元する．
    const opening = rawText.indexOf('<', position)
    if (opening < 0) {
      output.push(decodeHTML(rawText.slice(position)))
      break
    }
    if (position < opening) {
      output.push(decodeHTML(rawText.slice(position, opening)))
    }

    // タグを閉じる > がなければ，WebVTT の規則に従って本文の末尾でタグを終える．
    const closing = rawText.indexOf('>', opening + 1)
    const end = closing < 0 ? rawText.length : closing
    const tag = rawText.slice(opening + 1, end)
    position = end + 1

    if (tag.startsWith('/')) {
      const name = tag.slice(1)
      // 読みの終了タグを省いてルビを閉じた場合は，読みとルビの両方を閉じる．
      if (name === 'ruby' && openSpans.at(-1) === 'rt') {
        closeSpan()
      }
      if (openSpans.at(-1) === name) {
        closeSpan()
      }
      continue
    }

    // タグ名の後にはクラス名（ドット区切り）と注釈（空白区切り）を置ける．
    const name = /^[^.\t\n\f ]+/u.exec(tag)?.[0] ?? ''
    // 内部時刻と未知のタグは出力しない．rt は ruby の直下でだけ読みとして扱う．
    if (!spanNames.has(name) || (name === 'rt' && openSpans.at(-1) !== 'ruby')) {
      continue
    }
    openSpans.push(name)
    if (name === 'rt') {
      output.push('（')
    } else if (name === 'v') {
      const separator = tag.search(/[\t\n\f ]/u)
      const voice = separator < 0 ? '' : readVoiceName(tag.slice(separator + 1))
      if (voice !== '') {
        output.push(voice, ': ')
      }
    }
  }

  // 本文末尾で開いたままの読みも，同じ括弧の形式で返す．
  while (openSpans.length > 0) {
    closeSpan()
  }
  return output.join('')
}
