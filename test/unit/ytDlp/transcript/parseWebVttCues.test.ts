import { assert, describe, expect, it } from 'vitest'

import { AppError } from '#src/errors/index'
import { parseWebVttCues } from '#src/ytDlp/transcript/parseWebVttCues'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseWebVttCuesSuite } from '#test/cases/unit/ytDlp/transcript/parseWebVttCues'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseWebVttCuesSuite.cases
/**
 * Collect cues from a successful parse.
 *
 * @param input - Complete WebVTT source.
 * @returns All parsed cues in source order.
 * @throws If any result is a parsing failure.
 */
const parse = (input: string) =>
  [...parseWebVttCues(input)].map((result) => {
    assert(result.ok)
    return result.data
  })
/**
 * Build a minimal WebVTT document for cue parsing.
 *
 * @param body - Cue blocks to place after the header.
 * @returns The document with its header and the supplied body.
 */
const document = (body: string) => 'WEBVTT\n\n' + body
const firstBlock = '00:00:00.000 --> 00:00:01.000\nfirst'
const firstCue = { startSeconds: 0, endSeconds: 1, rawText: 'first', timingErrors: [] }

/**
 * Check that a final parsing failure terminates iteration.
 *
 * @param iterator - Cue iterator positioned at the expected final failure.
 * @returns The checked WebVTT parsing error.
 * @throws If the iterator ends early, returns a different result or continues after failure.
 */
const expectFinalFailure = (iterator: ReturnType<typeof parseWebVttCues>) => {
  const next = iterator.next()
  assert(!next.done)
  const error = expectFailureResult(next.value)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe('TRANSCRIPT_WEBVTT_INVALID')
  expect(error.code).toBe(3114)
  expect(error.params).toStrictEqual({})
  expect(iterator.next()).toStrictEqual({ value: undefined, done: true })
  return error
}

describe('parseWebVttCues', () => {
  it(caseTitle(cases.normal), () => {
    expect(
      parse(
        document(
          'first cue\n00:00:00.000 --> 00:00:01.250 align:start position:0%\nfirst\n\n' +
            '00:01.500 --> 00:02.750\nsecond',
        ),
      ),
    ).toStrictEqual([
      { startSeconds: 0, endSeconds: 1.25, rawText: 'first', timingErrors: [] },
      { startSeconds: 1.5, endSeconds: 2.75, rawText: 'second', timingErrors: [] },
    ])
  })

  it(caseTitle(cases.headerMetadata), () => {
    expect(
      parse('WEBVTT\nKind: captions\nLanguage: en\nfree header text\n\n' + firstBlock),
    ).toStrictEqual([firstCue])
  })

  it.each(
    caseRows(cases.signatureVariants, {
      bom: '\uFEFFWEBVTT',
      space: 'WEBVTT subtitle file',
      tab: 'WEBVTT\tsubtitle file',
    }),
  )('$name', ({ data }) => {
    expect(parse(data + '\n\n' + firstBlock)).toStrictEqual([firstCue])
  })

  it.each(
    caseRows(cases.invalidSignature, {
      empty: '',
      lowercase: 'webvtt\n\n' + firstBlock,
      leadingSpace: ' WEBVTT\n\n' + firstBlock,
      suffix: 'WEBVTT' + 'X\n\n' + firstBlock,
      formFeed: 'WEBVTT\f\n\n' + firstBlock,
    }),
  )('$name', ({ data }) => {
    const error = expectFinalFailure(parseWebVttCues(data))
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.emptyDocument, {
      signature: 'WEBVTT',
      newline: 'WEBVTT\n',
      blankLines: 'WEBVTT\n\n\n',
      metadata: 'WEBVTT\nKind: captions\nLanguage: en',
    }),
  )('$name', ({ data }) => {
    expect(parse(data)).toStrictEqual([])
  })

  it.each(
    caseRows(cases.nonSubtitleOnly, {
      note: 'NOTE comment\nmore comment text',
      style: 'STYLE \t\n::cue { color: red; }',
      region: 'REGION\t\nid:bottom\nwidth:40%',
    }),
  )('$name', ({ data }) => {
    expect(parse(document(data))).toStrictEqual([])
  })

  it(caseTitle(cases.nonSubtitleBlocks), () => {
    expect(
      parse(
        document(
          'STYLE\n::cue { color: red; }\n\nREGION\nid:bottom\nwidth:40%\n\n' +
            firstBlock +
            '\n\nNOTE\tcomment\nanother comment line\n\n00:00:02.000 --> 00:00:03.000\nsecond',
        ),
      ),
    ).toStrictEqual([
      firstCue,
      { startSeconds: 2, endSeconds: 3, rawText: 'second', timingErrors: [] },
    ])
  })

  it.each(
    caseRows(cases.identifiers, {
      ordinary: 'arbitrary identifier',
      notePrefix: 'NOTEBOOK',
      note: 'NOTE',
      style: 'STYLE',
      region: 'REGION',
    }),
  )('$name', ({ data }) => {
    expect(parse(document(data + '\n' + firstBlock))).toStrictEqual([firstCue])
  })

  it.each(caseRows(cases.unknownMarker, { note: 'NOTES', style: 'STYLES', region: 'REGIONS' }))(
    '$name',
    ({ data }) => {
      const iterator = parseWebVttCues(document(data + '\nunknown content'))
      expect(expectFinalFailure(iterator).cause).toStrictEqual({ offset: document('').length })
    },
  )

  it(caseTitle(cases.whitespace), () => {
    const body = ' \n  first  \n\t\nlast  '
    expect(parse(document('00:00:00.000 --> 00:00:01.000\n' + body + '\n\n'))).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: body, timingErrors: [] },
    ])
  })

  it(caseTitle(cases.rawMarkup), () => {
    const body = '<v Alice><ruby>東京<rt>とうきょう</rt></ruby> &lt;b&gt;<00:00:00.500></v>'
    expect(parse(document('00:00:00.000 --> 00:00:01.000\n' + body))).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: body, timingErrors: [] },
    ])
  })

  it.each(caseRows(cases.newlines, { lf: '\n', crlf: '\r\n', cr: '\r' }))('$name', ({ data }) => {
    const input = ['WEBVTT', '', '00:00:00.000 --> 00:00:01.000', 'first', 'second', ''].join(data)
    expect(parse(input)).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: 'first\nsecond', timingErrors: [] },
    ])
  })

  it.each(caseRows(cases.finalLine, { none: '', line: '\n', blank: '\n\n' }))(
    '$name',
    ({ data }) => {
      expect(parse(document(firstBlock + data))).toStrictEqual([firstCue])
    },
  )

  it(caseTitle(cases.nullCharacter), () => {
    expect(parse(document('00:00:00.000 --> 00:00:01.000\nfirst\0last'))).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: 'first\uFFFDlast', timingErrors: [] },
    ])
  })

  it(caseTitle(cases.damagedMiddle), () => {
    expect(
      parse(
        document(
          firstBlock +
            '\n\nBROKEN --> 00:00:08.000\nkeep this\n\n00:00:08.000 --> 00:00:12.000\nafter',
        ),
      ),
    ).toStrictEqual([
      firstCue,
      {
        startSeconds: null,
        endSeconds: 8,
        rawText: 'keep this',
        timingErrors: ['Could not parse the cue start time.'],
      },
      { startSeconds: 8, endSeconds: 12, rawText: 'after', timingErrors: [] },
    ])
  })

  it.each(
    caseRows(cases.timingParts, {
      missingStart: {
        line: ' --> 00:00:08.000',
        startSeconds: null,
        endSeconds: 8,
        timingErrors: ['Could not parse the cue start time.'],
      },
      missingEnd: {
        line: '00:00:01.000 --> ',
        startSeconds: 1,
        endSeconds: null,
        timingErrors: ['Could not parse the cue end time.'],
      },
      invalidEnd: {
        line: '00:00:01.000 --> invalid align:start',
        startSeconds: 1,
        endSeconds: null,
        timingErrors: ['Could not parse the cue end time.'],
      },
      bothInvalid: {
        line: 'invalid --> invalid',
        startSeconds: null,
        endSeconds: null,
        timingErrors: ['Could not parse the cue start time.', 'Could not parse the cue end time.'],
      },
    }),
  )('$name', ({ data }) => {
    const { line, ...times } = data
    expect(parse(document(line + '\nkept text'))).toStrictEqual([
      { ...times, rawText: 'kept text' },
    ])
  })

  it.each(
    caseRows(cases.invalidRange, {
      equal: { line: '00:00:03.000 --> 00:00:03.000', startSeconds: 3, endSeconds: 3 },
      reversed: { line: '00:00:08.000 --> 00:00:03.000', startSeconds: 8, endSeconds: 3 },
    }),
  )('$name', ({ data }) => {
    const { line, ...times } = data
    expect(parse(document(line + '\nkept text'))).toStrictEqual([
      {
        ...times,
        rawText: 'kept text',
        timingErrors: ['The cue end time must be later than its start time.'],
      },
    ])
  })

  it(caseTitle(cases.multipleArrows), () => {
    expect(
      parse(document('00:00:01.000 --> 00:00:02.000 --> 00:00:03.000\nkept text')),
    ).toStrictEqual([
      {
        startSeconds: 1,
        endSeconds: 2,
        rawText: 'kept text',
        timingErrors: ['The cue timing line contains multiple separators.'],
      },
    ])
  })

  it(caseTitle(cases.missingBlank), () => {
    expect(
      parse(document(firstBlock + '\nkeep previous line\n00:00:02.000 --> 00:00:03.000\nsecond')),
    ).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: 'first\nkeep previous line', timingErrors: [] },
      { startSeconds: 2, endSeconds: 3, rawText: 'second', timingErrors: [] },
    ])
  })

  it(caseTitle(cases.headerBoundary), () => {
    expect(parse('WEBVTT\nKind: captions\n' + firstBlock)).toStrictEqual([firstCue])
  })

  it(caseTitle(cases.noteBoundary), () => {
    expect(parse(document('NOTE\ncomment line\n' + firstBlock))).toStrictEqual([firstCue])
  })

  it(caseTitle(cases.emptyBody), () => {
    expect(
      parse(document('00:00:00.000 --> 00:00:01.000\n\n00:00:02.000 --> 00:00:03.000\nsecond')),
    ).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: '', timingErrors: [] },
      { startSeconds: 2, endSeconds: 3, rawText: 'second', timingErrors: [] },
    ])
  })

  it(caseTitle(cases.allTimingErrors), () => {
    expect(
      parse(document('invalid --> invalid\nfirst\n\ninvalid --> invalid\nsecond')),
    ).toStrictEqual([
      {
        startSeconds: null,
        endSeconds: null,
        rawText: 'first',
        timingErrors: ['Could not parse the cue start time.', 'Could not parse the cue end time.'],
      },
      {
        startSeconds: null,
        endSeconds: null,
        rawText: 'second',
        timingErrors: ['Could not parse the cue start time.', 'Could not parse the cue end time.'],
      },
    ])
  })

  it(caseTitle(cases.unknownBlock), () => {
    const iterator = parseWebVttCues(document('unknown content\nanother line'))
    expect(expectFinalFailure(iterator).cause).toStrictEqual({ offset: document('').length })
  })

  it(caseTitle(cases.laterUnknownBlock), () => {
    const iterator = parseWebVttCues(
      document(firstBlock + '\n\nunknown content\n\n00:00:02.000 --> 00:00:03.000\nsecond'),
    )
    expect(iterator.next()).toStrictEqual({ value: { ok: true, data: firstCue }, done: false })
    expect(expectFinalFailure(iterator).cause).toStrictEqual({
      offset: document(firstBlock + '\n\n').length,
    })
  })

  it(caseTitle(cases.normalizedOffset), () => {
    const prefix = 'WEBVTT\n\nNOTE 字🎵\n\n'
    const input = prefix.replaceAll('\n', '\r\n') + 'unknown content'
    expect(expectFinalFailure(parseWebVttCues(input)).cause).toStrictEqual({
      offset: prefix.length,
    })
  })

  it(caseTitle(cases.repeatedText), () => {
    expect(
      parse(document('00:00:00.000 --> 00:00:01.000\nsame\n\n00:00:01.000 --> 00:00:02.000\nsame')),
    ).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, rawText: 'same', timingErrors: [] },
      { startSeconds: 1, endSeconds: 2, rawText: 'same', timingErrors: [] },
    ])
  })
})
