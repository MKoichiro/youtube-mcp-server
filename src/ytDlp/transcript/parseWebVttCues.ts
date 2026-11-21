import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { parseWebVttTimestamp } from '#src/ytDlp/transcript/parseWebVttTimestamp'

/** 表示区間 1 件の時刻と，タグ・文字参照を含む元の本文．timingErrors には時刻行から判明した理由を格納する． */
export type WebVttCue = {
  readonly startSeconds: number | null
  readonly endSeconds: number | null
  readonly rawText: string
  readonly timingErrors: readonly string[]
}

// WebVTT の開始時刻と終了時刻を区切る記号．時刻行の識別にも使う．
const arrow = '-->'

// 改行を LF にそろえた文字列から，指定位置の 1 行だけを読む．
const readLine = (input: string, start: number) => {
  const newline = input.indexOf('\n', start)
  return newline < 0
    ? { text: input.slice(start), next: input.length }
    : { text: input.slice(start, newline), next: newline + 1 }
}

// 本文・ヘッダー・コメントの終端を探す．空行が欠けても次の時刻行を消費しない．
const findBoundary = (input: string, start: number): number => {
  let position = start
  while (position < input.length) {
    const line = readLine(input, position)
    if (line.text === '' || line.text.includes(arrow)) {
      break
    }
    position = line.next
  }
  return position
}

const parseTimingLine = (line: string) => {
  const separator = line.indexOf(arrow)
  const start = /^[ \t\f]*([^ \t\f]+)[ \t\f]*$/u.exec(line.slice(0, separator))?.[1] ?? ''
  const tail = line.slice(separator + arrow.length)
  // 終了時刻の後ろには表示位置などの設定が続くことがある．
  const end = /^[ \t\f]*([^ \t\f]*)/u.exec(tail)?.[1] ?? ''
  const startSeconds = parseWebVttTimestamp(start)
  const endSeconds = parseWebVttTimestamp(end)
  const timingErrors: string[] = []

  if (startSeconds === null) {
    timingErrors.push('Could not parse the cue start time.')
  }
  if (endSeconds === null) {
    timingErrors.push('Could not parse the cue end time.')
  }
  if (startSeconds !== null && endSeconds !== null && endSeconds <= startSeconds) {
    timingErrors.push('The cue end time must be later than its start time.')
  }
  if (tail.includes(arrow)) {
    timingErrors.push('The cue timing line contains multiple separators.')
  }
  return { startSeconds, endSeconds, timingErrors }
}

/**
 * WebVTT の各表示区間をファイル順に読み出す．
 *
 * @param webVtt - 取得した WebVTT 全文．
 * @returns 識別できた区間を成功 Result として順に返すイテレーター．
 * 署名不正または識別不能なブロックでは TRANSCRIPT_WEBVTT_INVALID を 1 件返して反復を終える．
 * ブロックを識別できない場合，cause.offset は改行を LF にそろえた文字列内の UTF-16 コード単位の位置．
 * @throws 解析中に生じた想定外の例外をそのまま伝える．
 */
export function* parseWebVttCues(webVtt: string): Generator<Result<WebVttCue>, void> {
  const input = webVtt.replace(/\r\n?/gu, '\n').replaceAll('\0', '\uFFFD')
  const header = readLine(input, 0)
  if (!/^\uFEFF?WEBVTT(?:[ \t]|$)/u.test(header.text)) {
    yield failure(EN.TRANSCRIPT_WEBVTT_INVALID)
    return
  }

  // YouTube がヘッダー内に出す Kind や Language などの行を読み飛ばす．
  let position = findBoundary(input, header.next)
  while (position < input.length) {
    const blockStart = position
    let line = readLine(input, position)
    position = line.next
    if (line.text === '') {
      continue
    }
    if (!line.text.includes(arrow)) {
      const following = readLine(input, position)
      if (following.text.includes(arrow)) {
        // 時刻行の直前の 1 行は任意の字幕 ID．
        line = following
        position = line.next
      } else if (/^(?:NOTE(?:[ \t]|$)|(?:STYLE|REGION)[ \t\f]*$)/u.test(line.text)) {
        position = findBoundary(input, position)
        continue
      } else {
        yield failure(EN.TRANSCRIPT_WEBVTT_INVALID, { cause: { offset: blockStart } })
        return
      }
    }

    const bodyStart = position
    position = findBoundary(input, bodyStart)
    // 最後の行終端だけを除き，本文中の改行やスペースだけの行も保持する．
    const bodyEnd = position > bodyStart && input[position - 1] === '\n' ? position - 1 : position
    yield success({ ...parseTimingLine(line.text), rawText: input.slice(bodyStart, bodyEnd) })
  }
}
