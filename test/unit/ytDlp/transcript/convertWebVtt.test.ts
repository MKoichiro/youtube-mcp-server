import { afterEach, describe, expect, it, vi } from 'vitest'

import { convertWebVtt } from '#src/ytDlp/transcript/convertWebVtt'
import * as cueText from '#src/ytDlp/transcript/formatWebVttCueText'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { convertWebVttSuite } from '#test/cases/unit/ytDlp/transcript/convertWebVtt'

const cases = convertWebVttSuite.cases
const document = (body: string) => 'WEBVTT\n\n' + body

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
    expect(convertWebVtt(data)).toStrictEqual([])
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

    expect(convertWebVtt(input)).toStrictEqual([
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

    expect(convertWebVtt(input)).toStrictEqual([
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
    expect(convertWebVtt(document(data.line + '\n<b>kept &amp; readable</b>'))).toStrictEqual([
      {
        startSeconds: data.startSeconds,
        endSeconds: data.endSeconds,
        text: 'kept & readable',
        error: { message: data.message },
      },
    ])
  })

  it.each(
    caseRows(cases.invalidRange, {
      equal: { line: '00:00:03.000 --> 00:00:03.000', startSeconds: 3, endSeconds: 3 },
      reverse: { line: '00:00:08.000 --> 00:00:03.000', startSeconds: 8, endSeconds: 3 },
    }),
  )('$name', ({ data }) => {
    expect(convertWebVtt(document(data.line + '\n<b>kept</b>'))).toStrictEqual([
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
      convertWebVtt(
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
    expect(convertWebVtt(document(data))).toStrictEqual([
      { startSeconds: 1, endSeconds: 2, text: '' },
    ])
  })

  it(caseTitle(cases.repeatedOrder), () => {
    expect(
      convertWebVtt(
        document('00:00:05.000 --> 00:00:08.000\nsame\n\n00:00:01.000 --> 00:00:03.000\nsame'),
      ),
    ).toStrictEqual([
      { startSeconds: 5, endSeconds: 8, text: 'same' },
      { startSeconds: 1, endSeconds: 3, text: 'same' },
    ])
  })

  it.each(
    caseRows(cases.structureFailure, {
      signature: { input: 'invalid', message: 'Missing WebVTT signature' },
      firstBlock: { input: document('unknown content'), message: 'Unrecognized WebVTT block' },
      laterBlock: {
        input: document(
          '00:00:00.000 --> 00:00:01.000\nfirst\n\nunknown content\n\n' +
            '00:00:02.000 --> 00:00:03.000\nsecond',
        ),
        message: 'Unrecognized WebVTT block',
      },
    }),
  )('$name', ({ data }) => {
    expect(() => convertWebVtt(data.input)).toThrow(data.message)
  })

  it(caseTitle(cases.bodyFailure), () => {
    const original = cueText.formatWebVttCueText
    vi.spyOn(cueText, 'formatWebVttCueText')
      .mockImplementationOnce(original)
      .mockImplementationOnce(() => {
        throw new Error('Private formatter detail')
      })

    expect(
      convertWebVtt(
        document(
          '00:00:00.000 --> 00:00:01.000\n<b>before</b>\n\n' +
            '00:00:01.000 --> 00:00:02.000\nmiddle\n\n' +
            '00:00:02.000 --> 00:00:03.000\n<i>after</i>',
        ),
      ),
    ).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, text: 'before' },
      {
        startSeconds: 1,
        endSeconds: 2,
        text: null,
        error: { message: 'Could not convert the cue text.' },
      },
      { startSeconds: 2, endSeconds: 3, text: 'after' },
    ])

    expect(convertWebVtt(document('00:00:00.000 --> 00:00:01.000\n<b>again</b>'))).toStrictEqual([
      { startSeconds: 0, endSeconds: 1, text: 'again' },
    ])
  })

  it(caseTitle(cases.combinedFailure), () => {
    vi.spyOn(cueText, 'formatWebVttCueText').mockImplementationOnce(() => {
      throw new Error('Private formatter detail')
    })

    expect(convertWebVtt(document('invalid --> 00:00:03.000\ntext'))).toStrictEqual([
      {
        startSeconds: null,
        endSeconds: 3,
        text: null,
        error: {
          message: 'Could not parse the cue start time. Could not convert the cue text.',
        },
      },
    ])
  })

  it(caseTitle(cases.multipleSeparators), () => {
    expect(
      convertWebVtt(document('00:00:01.000 --> 00:00:02.000 --> 00:00:03.000\n<b>kept</b>')),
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
