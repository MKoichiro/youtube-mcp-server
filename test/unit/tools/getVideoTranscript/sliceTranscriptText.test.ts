import { describe, expect, it } from 'vitest'

import { sliceTranscriptText } from '#src/tools/getVideoTranscript/sliceTranscriptText'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { sliceTranscriptTextSuite } from '#test/cases/unit/tools/getVideoTranscript/sliceTranscriptText'

const cases = sliceTranscriptTextSuite.cases
const family = '👨‍👩‍👧‍👦'
const flag = '🇯🇵'

describe('sliceTranscriptText', () => {
  it.each(
    caseRows(cases.ordinary, {
      prefix: { text: 'abcde', offset: 0, limit: 2, expected: { text: 'ab', nextTextOffset: 2 } },
      middle: { text: 'abcde', offset: 2, limit: 2, expected: { text: 'cd', nextTextOffset: 4 } },
      exact: {
        text: 'abcde',
        offset: 2,
        limit: 3,
        expected: { text: 'cde', nextTextOffset: null },
      },
      above: {
        text: 'abcde',
        offset: 2,
        limit: 4,
        expected: { text: 'cde', nextTextOffset: null },
      },
      empty: { text: '', offset: 0, limit: 3, expected: { text: '', nextTextOffset: null } },
      emptyZero: { text: '', offset: 0, limit: 0, expected: { text: '', nextTextOffset: null } },
      end: { text: 'abc', offset: 3, limit: 2, expected: { text: '', nextTextOffset: null } },
      endZero: { text: 'abc', offset: 3, limit: 0, expected: { text: '', nextTextOffset: null } },
      zero: { text: 'abc', offset: 1, limit: 0, expected: { text: '', nextTextOffset: 1 } },
      maximum: {
        text: 'abc',
        offset: 1,
        limit: Number.MAX_SAFE_INTEGER,
        expected: { text: 'bc', nextTextOffset: null },
      },
      negativeZero: {
        text: 'abc',
        offset: -0,
        limit: -0,
        expected: { text: '', nextTextOffset: 0 },
      },
    }),
  )('$name', ({ data: { text, offset, limit, expected } }) => {
    expect(sliceTranscriptText(text, offset, limit)).toStrictEqual(expected)
  })

  it.each(
    caseRows(cases.clusters, {
      combining: { text: 'e\u0301x', offset: 0, expected: { text: 'e\u0301', nextTextOffset: 2 } },
      emoji: { text: '😀x', offset: 0, expected: { text: '😀', nextTextOffset: 2 } },
      family: { text: family + 'x', offset: 0, expected: { text: family, nextTextOffset: 11 } },
      flag: { text: flag + 'x', offset: 0, expected: { text: flag, nextTextOffset: 4 } },
      crlf: { text: '\r\nx', offset: 0, expected: { text: '\r\n', nextTextOffset: 2 } },
      prepend: { text: '\u0600ax', offset: 0, expected: { text: '\u0600a', nextTextOffset: 2 } },
      loneHigh: { text: '\ud800x', offset: 0, expected: { text: '\ud800', nextTextOffset: 1 } },
      loneLow: { text: '\udc00x', offset: 0, expected: { text: '\udc00', nextTextOffset: 1 } },
      afterEmoji: { text: '😀xy', offset: 2, expected: { text: 'x', nextTextOffset: 3 } },
      afterFlag: { text: flag + 'xy', offset: 4, expected: { text: 'x', nextTextOffset: 5 } },
    }),
  )('$name', ({ data: { text, offset, expected } }) => {
    expect(sliceTranscriptText(text, offset, 1)).toStrictEqual(expected)
  })

  it.each(
    caseRows(cases.invalidBoundary, {
      surrogatePair: { text: '😀x', offset: 1, limit: 1 },
      combining: { text: 'e\u0301x', offset: 1, limit: 1 },
      familyJoiner: { text: family + 'x', offset: 2, limit: 1 },
      familyMember: { text: family + 'x', offset: 3, limit: 1 },
      flag: { text: flag + 'x', offset: 2, limit: 1 },
      crlf: { text: 'a\r\nb', offset: 2, limit: 1 },
      prepend: { text: '\u0600a', offset: 1, limit: 1 },
      zeroLimit: { text: 'e\u0301x', offset: 1, limit: 0 },
    }),
  )('$name', ({ data: { text, offset, limit } }) => {
    expect(() => sliceTranscriptText(text, offset, limit)).toThrow(RangeError)
  })

  it.each(
    caseRows(cases.invalidOffset, {
      negative: -1,
      fraction: 0.5,
      nan: Number.NaN,
      infinity: Infinity,
      negativeInfinity: -Infinity,
      unsafe: Number.MAX_SAFE_INTEGER + 1,
      pastEnd: 4,
    }),
  )('$name', ({ data }) => {
    expect(() => sliceTranscriptText('abc', data, 1)).toThrow(RangeError)
  })

  it.each(
    caseRows(cases.invalidLimit, {
      negative: -1,
      fraction: 0.5,
      nan: Number.NaN,
      infinity: Infinity,
      negativeInfinity: -Infinity,
      unsafe: Number.MAX_SAFE_INTEGER + 1,
    }),
  )('$name', ({ data }) => {
    expect(() => sliceTranscriptText('abc', 3, data)).toThrow(RangeError)
  })

  it(caseTitle(cases.preservesText), () => {
    const text = ' e\u0301\r\nx\n '

    expect(sliceTranscriptText(text, 0, 3)).toStrictEqual({
      text: ' e\u0301\r\n',
      nextTextOffset: 5,
    })
    expect(sliceTranscriptText(text, 0, 100)).toStrictEqual({ text, nextTextOffset: null })
  })

  it(caseTitle(cases.successiveSlices), () => {
    const text = 'Ae\u0301👨‍👩‍👧‍👦🇯🇵\r\nZ'
    // Use fixed expected UTF-16 offsets independent of the application's Segmenter.
    const expectedSlices = [
      { text: 'A', nextTextOffset: 1 },
      { text: 'e\u0301', nextTextOffset: 3 },
      { text: family, nextTextOffset: 14 },
      { text: flag, nextTextOffset: 18 },
      { text: '\r\n', nextTextOffset: 20 },
      { text: 'Z', nextTextOffset: null },
    ]
    const pieces: string[] = []
    let offset = 0

    for (const expected of expectedSlices) {
      const result = sliceTranscriptText(text, offset, 1)
      expect(result).toStrictEqual(expected)
      pieces.push(result.text)
      if (result.nextTextOffset !== null) {
        offset = result.nextTextOffset
      }
    }

    expect(pieces.join('')).toBe(text)
  })
})
