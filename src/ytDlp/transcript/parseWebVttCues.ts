import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { parseWebVttTimestamp } from '#src/ytDlp/transcript/parseWebVttTimestamp'

/** Timing and raw tagged text of one cue. timingErrors describes problems detected in its timing line. */
export type WebVttCue = {
  readonly startSeconds: number | null
  readonly endSeconds: number | null
  readonly rawText: string
  readonly timingErrors: readonly string[]
}

// Separator between WebVTT start and end timestamps, also used to recognize timing lines.
const arrow = '-->'

/**
 * Reads one line from an LF-normalized string at the given offset.
 *
 * @param input - WebVTT document with LF line endings.
 * @param start - UTF-16 offset of the line to read.
 * @returns Line text without the terminator and the offset of the next line or end of input.
 */
const readLine = (input: string, start: number) => {
  const newline = input.indexOf('\n', start)
  return newline < 0
    ? { text: input.slice(start), next: input.length }
    : { text: input.slice(start, newline), next: newline + 1 }
}

/**
 * Finds the end of cue text, a header, or a comment without consuming a timing line after a missing blank line.
 *
 * @param input - WebVTT document with LF line endings.
 * @param start - UTF-16 offset at which scanning starts.
 * @returns The offset of the next blank or timing line, or the end of the input.
 */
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

/**
 * Reads cue timestamps and records timing errors independently of cue text.
 *
 * @param line - A timing line containing the WebVTT arrow separator.
 * @returns Start and end times in seconds, null for invalid timestamps, and any detected timing errors.
 */
const parseTimingLine = (line: string) => {
  const separator = line.indexOf(arrow)
  const start = /^[ \t\f]*([^ \t\f]+)[ \t\f]*$/u.exec(line.slice(0, separator))?.[1] ?? ''
  const tail = line.slice(separator + arrow.length)
  // Display settings may follow the end timestamp.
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
 * Yields WebVTT cues in file order.
 *
 * @param webVtt - Complete WebVTT source text.
 * @returns An iterator yielding each recognized cue as a success result.
 * An invalid signature or unrecognized block yields TRANSCRIPT_WEBVTT_INVALID once and ends iteration.
 * For an unrecognized block, cause.offset is the UTF-16 code unit offset in the LF-normalized text.
 * @throws Propagates unexpected parsing exceptions during iteration.
 */
export function* parseWebVttCues(webVtt: string): Generator<Result<WebVttCue>, void> {
  const input = webVtt.replace(/\r\n?/gu, '\n').replaceAll('\0', '\uFFFD')
  const header = readLine(input, 0)
  if (!/^\uFEFF?WEBVTT(?:[ \t]|$)/u.test(header.text)) {
    yield failure(EN.TRANSCRIPT_WEBVTT_INVALID)
    return
  }

  // Skip YouTube header metadata such as Kind and Language.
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
        // A single line before a timing line is an optional cue identifier.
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
    // Remove only the final line ending. Preserve internal newlines and lines containing spaces.
    const bodyEnd = position > bodyStart && input[position - 1] === '\n' ? position - 1 : position
    yield success({ ...parseTimingLine(line.text), rawText: input.slice(bodyStart, bodyEnd) })
  }
}
