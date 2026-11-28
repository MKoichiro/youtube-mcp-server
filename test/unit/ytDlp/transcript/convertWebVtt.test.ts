import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure } from '#src/result/index'
import { convertWebVtt } from '#src/ytDlp/transcript/convertWebVtt'
import * as cueText from '#src/ytDlp/transcript/formatWebVttCueText'
import * as cueParser from '#src/ytDlp/transcript/parseWebVttCues'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { convertWebVttSuite } from '#test/cases/unit/ytDlp/transcript/convertWebVtt'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = convertWebVttSuite.cases
/**
 * Build a WebVTT document around a fixture body.
 *
 * @param body - Text following the WebVTT header.
 * @returns The complete document with a blank line after its header.
 */
const document = (body: string) => 'WEBVTT\n\n' + body

const cancellation = { message: 'transcript conversion cancelled' }

/**
 * Verify that conversion propagates the deadline check's original reason object.
 *
 * @param input - WebVTT source text.
 * @param signal - Aborted signal whose reason the converter must propagate.
 * @returns No value. Checks the original reason by identity.
 * @throws If conversion fails to propagate the expected reason.
 */
const expectCancelledConversion = (input: string, signal: AbortSignal) => {
  let thrown: unknown
  try {
    convertWebVtt(input, () => signal.throwIfAborted())
  } catch (error) {
    thrown = error
  }
  expect(thrown).toBe(cancellation)
}

/**
 * Extract segments from a valid WebVTT document.
 *
 * @param webVtt - Complete WebVTT source.
 * @returns The converted transcript data.
 * @throws If conversion fails.
 */
const convertSuccessfully = (webVtt: string) => {
  const result = convertWebVtt(webVtt)
  assert(result.ok)
  return result.data
}

/**
 * Check that conversion propagates the formatter's error.
 *
 * @param webVtt - WebVTT document that exercises the failing formatter.
 * @param cause - Original exception raised by the formatter.
 * @returns No value. Checks error identity.
 * @throws If conversion does not throw the expected error.
 */
const expectFormatterFailure = (webVtt: string, cause: TypeError) => {
  let thrown: unknown
  try {
    convertWebVtt(webVtt)
  } catch (error) {
    thrown = error
  }
  expect(thrown).toBe(cause)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('convertWebVtt', () => {
  it.each(
    caseRows(cases.empty, {
      header: 'WEBVTT\n\n',
      metadata: 'WEBVTT\nKind: captions\nLanguage: en\n\n',
      blocks: document(
        'NOTE comment\n\nSTYLE\n::cue { color: red; }\n\nREGION\nid:bottom\nwidth:40%',
      ),
    }),
  )('$name', ({ data }) => {
    expect(convertWebVtt(data)).toStrictEqual({ ok: true, data: [] })
  })

  it(caseTitle(cases.cancelBeforeParsing), () => {
    const parse = vi.spyOn(cueParser, 'parseWebVttCues')
    expectCancelledConversion('WEBVTT', AbortSignal.abort(cancellation))
    expect(parse).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelAfterReading, {
      valid: document('00:00.000 --> 00:01.000\nfirst'),
      invalid: 'invalid signature',
    }),
  )('$name', ({ data }) => {
    const controller = new AbortController()
    const parse = cueParser.parseWebVttCues
    vi.spyOn(cueParser, 'parseWebVttCues').mockImplementationOnce(function* (input) {
      for (const cue of parse(input)) {
        controller.abort(cancellation)
        yield cue
      }
    })
    const format = vi.spyOn(cueText, 'formatWebVttCueText')

    expectCancelledConversion(data, controller.signal)
    expect(format).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelAfterFormatting), () => {
    const controller = new AbortController()
    const readNext = vi.fn()
    const parse = cueParser.parseWebVttCues
    vi.spyOn(cueParser, 'parseWebVttCues').mockImplementationOnce(function* (input) {
      for (const cue of parse(input)) {
        yield cue
        readNext()
      }
    })
    const format = cueText.formatWebVttCueText
    vi.spyOn(cueText, 'formatWebVttCueText').mockImplementationOnce((rawText) => {
      const text = format(rawText)
      controller.abort(cancellation)
      return text
    })

    expectCancelledConversion(
      document('00:00.000 --> 00:01.000\nfirst\n\n00:01.000 --> 00:02.000\nsecond'),
      controller.signal,
    )
    expect(readNext).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelAtEnd, {
      empty: document('NOTE comment'),
      trailingComment: document('00:00.000 --> 00:01.000\nfirst\n\nNOTE comment'),
    }),
  )('$name', ({ data }) => {
    const controller = new AbortController()
    const parse = cueParser.parseWebVttCues
    vi.spyOn(cueParser, 'parseWebVttCues').mockImplementationOnce(function* (input) {
      yield* parse(input)
      controller.abort(cancellation)
    })

    expectCancelledConversion(data, controller.signal)
  })

  it(caseTitle(cases.composed), () => {
    const input = [
      'WEBVTT',
      'Kind: captions',
      'Language: ja',
      '',
      'intro',
      '00:00:01.250 --> 00:00:08.500 align:start',
      '<v 太郎><b>今日は</b><ruby>東京<rt>とうきょう</rt></ruby>へ<00:00:02.000>行きます．',
      'A &amp; B，タグは &lt;b&gt;，文字は &amp;lt;．</v>',
      '',
    ].join('\n')

    expect(convertSuccessfully(input)).toStrictEqual([
      {
        startSeconds: 1.25,
        endSeconds: 8.5,
        text: '太郎: 今日は東京（とうきょう）へ行きます．\nA & B，タグは <b>，文字は &lt;．',
      },
    ])
  })

  it(caseTitle(cases.middleTimingError), () => {
    const input = [
      '\uFEFFWEBVTT',
      '',
      '00:00.000 --> 00:03.000',
      'before',
      '',
      'bad --> 00:08.000',
      '<b>still readable</b>',
      '00:08.000 --> 00:12.000',
      'again',
      'again',
    ].join('\r\n')

    expect(convertSuccessfully(input)).toStrictEqual([
      { startSeconds: 0, endSeconds: 3, text: 'before' },
      {
        startSeconds: null,
        endSeconds: 8,
        text: 'still readable',
        error: { message: 'Could not parse the cue start time.' },
      },
      { startSeconds: 8, endSeconds: 12, text: 'again\nagain' },
    ])
  })

  it.each(
    caseRows(cases.partialTimes, {
      start: {
        line: 'invalid --> 00:00:03.000',
        startSeconds: null,
        endSeconds: 3,
        message: 'Could not parse the cue start time.',
      },
      end: {
        line: '00:00:01.000 --> invalid',
        startSeconds: 1,
        endSeconds: null,
        message: 'Could not parse the cue end time.',
      },
      both: {
        line: 'invalid --> invalid',
        startSeconds: null,
        endSeconds: null,
        message: 'Could not parse the cue start time. Could not parse the cue end time.',
      },
    }),
  )('$name', ({ data }) => {
    expect(convertSuccessfully(document(data.line + '\n<b>kept &amp; readable</b>'))).toStrictEqual(
      [
        {
          startSeconds: data.startSeconds,
          endSeconds: data.endSeconds,
          text: 'kept & readable',
          error: { message: data.message },
        },
      ],
    )
  })

  it.each(
    caseRows(cases.invalidRange, {
      equal: { line: '00:00:03.000 --> 00:00:03.000', startSeconds: 3, endSeconds: 3 },
      reverse: { line: '00:00:08.000 --> 00:00:03.000', startSeconds: 8, endSeconds: 3 },
    }),
  )('$name', ({ data }) => {
    expect(convertSuccessfully(document(data.line + '\n<b>kept</b>'))).toStrictEqual([
      {
        startSeconds: data.startSeconds,
        endSeconds: data.endSeconds,
        text: 'kept',
        error: { message: 'The cue end time must be later than its start time.' },
      },
    ])
  })

  it(caseTitle(cases.allErrors), () => {
    expect(
      convertSuccessfully(
        document('invalid --> invalid\nfirst\n\n00:00:01.000 --> invalid\n<b>second</b>'),
      ),
    ).toStrictEqual([
      {
        startSeconds: null,
        endSeconds: null,
        text: 'first',
        error: {
          message: 'Could not parse the cue start time. Could not parse the cue end time.',
        },
      },
      {
        startSeconds: 1,
        endSeconds: null,
        text: 'second',
        error: { message: 'Could not parse the cue end time.' },
      },
    ])
  })

  it.each(
    caseRows(cases.emptyText, {
      empty: '00:00:01.000 --> 00:00:02.000\n\n',
      markup: '00:00:01.000 --> 00:00:02.000\n<b></b>',
    }),
  )('$name', ({ data }) => {
    expect(convertSuccessfully(document(data))).toStrictEqual([
      { startSeconds: 1, endSeconds: 2, text: '' },
    ])
  })

  it(caseTitle(cases.repeatedOrder), () => {
    expect(
      convertSuccessfully(
        document('00:00:05.000 --> 00:00:08.000\nsame\n\n00:00:01.000 --> 00:00:03.000\nsame'),
      ),
    ).toStrictEqual([
      { startSeconds: 5, endSeconds: 8, text: 'same' },
      { startSeconds: 1, endSeconds: 3, text: 'same' },
    ])
  })

  it.each(
    caseRows(cases.structureFailure, {
      signature: 'invalid',
      firstBlock: document('unknown content'),
      laterBlock: document(
        '00:00:00.000 --> 00:00:01.000\nfirst\n\nunknown content\n\n' +
          '00:00:02.000 --> 00:00:03.000\nsecond',
      ),
    }),
  )('$name', ({ data }) => {
    const result = convertWebVtt(data)
    const error = expectFailureResult(result)
    expect(result).toStrictEqual({ ok: false, error })
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_WEBVTT_INVALID')
    expect(error.code).toBe(3114)
    expect(error.params).toStrictEqual({})
  })

  it(caseTitle(cases.parserFailure), () => {
    const invalid = failure(EN.TRANSCRIPT_WEBVTT_INVALID, { cause: { offset: 8 } })
    vi.spyOn(cueParser, 'parseWebVttCues').mockImplementationOnce(function* () {
      yield invalid
    })

    expect(convertWebVtt(document('unknown content'))).toBe(invalid)
  })

  it(caseTitle(cases.bodyFailure), () => {
    const cause = new TypeError('Private formatter detail')
    const original = cueText.formatWebVttCueText
    const format = vi.spyOn(cueText, 'formatWebVttCueText')
    format.mockImplementationOnce(original).mockImplementationOnce(() => {
      throw cause
    })

    expectFormatterFailure(
      document(
        '00:00:00.000 --> 00:00:01.000\n<b>before</b>\n\n' +
          '00:00:01.000 --> 00:00:02.000\nmiddle\n\n' +
          '00:00:02.000 --> 00:00:03.000\n<i>after</i>',
      ),
      cause,
    )
    expect(format.mock.calls).toStrictEqual([['<b>before</b>'], ['middle']])

    expect(
      convertSuccessfully(document('00:00:00.000 --> 00:00:01.000\n<b>again</b>')),
    ).toStrictEqual([{ startSeconds: 0, endSeconds: 1, text: 'again' }])
  })

  it(caseTitle(cases.combinedFailure), () => {
    const cause = new TypeError('Private formatter detail')
    vi.spyOn(cueText, 'formatWebVttCueText').mockImplementationOnce(() => {
      throw cause
    })

    expectFormatterFailure(document('invalid --> 00:00:03.000\ntext'), cause)
  })

  it(caseTitle(cases.multipleSeparators), () => {
    expect(
      convertSuccessfully(document('00:00:01.000 --> 00:00:02.000 --> 00:00:03.000\n<b>kept</b>')),
    ).toStrictEqual([
      {
        startSeconds: 1,
        endSeconds: 2,
        text: 'kept',
        error: { message: 'The cue timing line contains multiple separators.' },
      },
    ])
  })
})
