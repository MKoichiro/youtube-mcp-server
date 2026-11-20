import { describe, expect, it } from 'vitest'

import { countTranscriptJsonCharacters } from '#src/tools/getVideoTranscript/countTranscriptJsonCharacters'
import { encodeTranscriptCursor } from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import type {
  TranscriptPage,
  TranscriptPageSegment,
} from '#src/tools/getVideoTranscript/transcriptPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { countTranscriptJsonCharactersSuite } from '#test/cases/unit/tools/getVideoTranscript/countTranscriptJsonCharacters'

const cases = countTranscriptJsonCharactersSuite.cases
const segment: TranscriptPageSegment = { startSeconds: 0, endSeconds: 1, text: '' }
const partialError: TranscriptPageSegment = {
  startSeconds: null,
  endSeconds: 1,
  text: null,
  error: { message: 'x' },
}
const errorFragment: TranscriptPageSegment = { ...partialError, text: 'a', partial: true }
const emptyPage: TranscriptPage = {
  videoId: '12345678901',
  language: 'ja',
  subtitleType: 'manual',
  segments: [],
  nextCursor: null,
}
const nextCursor = encodeTranscriptCursor({
  version: 1,
  transcriptId: '12345678-1234-4234-8234-123456789abc',
  position: { segmentIndex: 1, textOffset: 0 },
})

describe('countTranscriptJsonCharacters', () => {
  // 空の本文を持つ区間の JSON は 43 文字．期待値は製品の計数処理から作らない．
  it.each(
    caseRows(cases.limits, {
      emptyText: { value: segment, maxChars: 100, expected: 43 },
      exact: { value: { ...segment, text: 'abc' }, maxChars: 46, expected: 46 },
      oneOver: { value: { ...segment, text: 'abcd' }, maxChars: 46, expected: 47 },
      farOver: {
        value: { ...segment, text: 'a'.repeat(100_000) },
        maxChars: 50_000,
        expected: 50_001,
      },
      zero: { value: segment, maxChars: 0, expected: 1 },
      negativeZero: { value: segment, maxChars: -0, expected: 1 },
      maximum: { value: segment, maxChars: Number.MAX_SAFE_INTEGER, expected: 43 },
    }),
  )('$name', ({ data: { value, maxChars, expected } }) => {
    expect(countTranscriptJsonCharacters(value, maxChars)).toBe(expected)
  })

  it.each(
    caseRows(cases.unicode, {
      japanese: { value: { ...segment, text: 'あいう' }, expected: 46 },
      emoji: { value: { ...segment, text: '😀' }, expected: 44 },
      family: { value: { ...segment, text: '👨‍👩‍👧‍👦' }, expected: 44 },
      flag: { value: { ...segment, text: '🇯🇵' }, expected: 44 },
      combiningLetter: { value: { ...segment, text: 'e\u0301' }, expected: 44 },
      leadingCombining: { value: { ...segment, text: '\u0301' }, expected: 43 },
      trailingPrepend: { value: { ...segment, text: '\u0600' }, expected: 43 },
      bothBoundaries: { value: { ...segment, text: '\u0301\u0600' }, expected: 43 },
      letterAfterCombining: { value: { ...segment, text: '\u0301a' }, expected: 44 },
      decimalTimes: { value: { ...segment, startSeconds: 0.25, endSeconds: 1.5 }, expected: 48 },
    }),
  )('$name', ({ data: { value, expected } }) => {
    expect(countTranscriptJsonCharacters(value, 100)).toBe(expected)
  })

  it.each(
    caseRows(cases.escapes, {
      quote: { text: '"', expected: 45 },
      backslash: { text: '\\', expected: 45 },
      newline: { text: '\n', expected: 45 },
      tab: { text: '\t', expected: 45 },
      crlf: { text: '\r\n', expected: 47 },
      control: { text: '\0', expected: 49 },
      loneSurrogate: { text: '\ud800', expected: 49 },
    }),
  )('$name', ({ data: { text, expected } }) => {
    expect(countTranscriptJsonCharacters({ ...segment, text }, 100)).toBe(expected)
  })

  it.each(
    caseRows(cases.pageData, {
      fragment: { value: { ...segment, partial: true as const }, expected: 58 },
      partialError: { value: partialError, expected: 72 },
      errorFragment: { value: errorFragment, expected: 86 },
      emptyPage: { value: emptyPage, expected: 97 },
      unknownAutomatic: {
        value: { ...emptyPage, language: null, subtitleType: 'automatic' as const },
        expected: 100,
      },
      cursorPage: { value: { ...emptyPage, segments: [segment], nextCursor }, expected: 288 },
      errorCursorPage: {
        value: { ...emptyPage, segments: [errorFragment], nextCursor },
        expected: 331,
      },
    }),
  )('$name', ({ data: { value, expected } }) => {
    expect(countTranscriptJsonCharacters(value, 1000)).toBe(expected)
    expect(countTranscriptJsonCharacters(value, expected)).toBe(expected)
    expect(countTranscriptJsonCharacters(value, expected - 2)).toBe(expected - 1)
  })

  it(caseTitle(cases.frozenInput), () => {
    const frozenSegment = Object.freeze({ startSeconds: 0, endSeconds: 1, text: '' })
    const segments = Object.freeze([frozenSegment])
    const page = Object.freeze({ ...emptyPage, segments })

    expect(countTranscriptJsonCharacters(page, 1000)).toBe(140)
    expect(page).toStrictEqual({ ...emptyPage, segments: [segment] })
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
    expect(() => countTranscriptJsonCharacters(segment, data)).toThrow(RangeError)
  })
})
