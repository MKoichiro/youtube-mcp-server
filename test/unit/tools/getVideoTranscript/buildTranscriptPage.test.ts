import { deepStrictEqual, throws } from 'node:assert/strict'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildTranscriptPage } from '#src/tools/getVideoTranscript/buildTranscriptPage'
import * as characterCount from '#src/tools/getVideoTranscript/countTranscriptJsonCharacters'
import * as textSlice from '#src/tools/getVideoTranscript/sliceTranscriptText'
import type { TranscriptPosition } from '#src/tools/getVideoTranscript/transcriptCursor'
import { decodeTranscriptCursor } from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import type {
  TranscriptData,
  TranscriptMetadata,
} from '#src/tools/getVideoTranscript/transcriptData'
import type {
  TranscriptPage,
  TranscriptPageSegment,
} from '#src/tools/getVideoTranscript/transcriptPage'
import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { buildTranscriptPageSuite } from '#test/cases/unit/tools/getVideoTranscript/buildTranscriptPage'

const cases = buildTranscriptPageSuite.cases
const transcriptId = '12345678-1234-4234-8234-123456789abc'
const metadata: TranscriptMetadata = {
  videoId: 'dQw4w9WgXcQ',
  language: 'ja',
  subtitleType: 'manual',
}
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
/**
 * Builds a one-second transcript segment.
 *
 * @param text - Subtitle text.
 * @param startSeconds - Start time in seconds, defaulting to zero.
 * @returns A complete segment ending one second after its start.
 */
const normal = (text: string, startSeconds = 0): TranscriptSegment => ({
  startSeconds,
  endSeconds: startSeconds + 1,
  text,
})
const unreadable: TranscriptSegment = {
  startSeconds: null,
  endSeconds: null,
  text: null,
  error: { message: 'Unreadable cue.' },
}
/**
 * Builds a transcript with the shared fixture metadata.
 *
 * @param segments - Segments in their original order.
 * @returns The transcript fixture containing those segments.
 */
const transcript = (segments: readonly TranscriptSegment[]): TranscriptData => ({
  ...metadata,
  segments,
})

/**
 * Count the complete JSON independently of the application's bounded counter.
 *
 * @param page - Complete page to serialize.
 * @returns The exact grapheme count of the serialized page.
 */
const countPage = (page: TranscriptPage): number => {
  const json = JSON.stringify(page)
  // For printable ASCII, UTF-16 length equals grapheme count.
  if (/^[\x20-\x7e]*$/u.test(json)) {
    return json.length
  }
  const iterator = segmenter.segment(json)[Symbol.iterator]()
  let count = 0
  while (!iterator.next().done) {
    count += 1
  }
  return count
}

/**
 * Builds a page and asserts its serialized size.
 *
 * @param data - Complete transcript to paginate.
 * @param position - Starting position, defaulting to the first segment.
 * @returns The page built within the size limit.
 * @throws Fails if the page cannot be represented or exceeds the limit.
 */
const requirePage = (
  data: TranscriptData,
  position: TranscriptPosition = { segmentIndex: 0, textOffset: 0 },
): TranscriptPage => {
  const page = buildTranscriptPage(data, transcriptId, position)
  expect(page).not.toBeNull()
  if (page === null) {
    throw new Error('Expected a representable page.')
  }
  expect(countPage(page)).toBeLessThanOrEqual(50_000)
  return page
}

/**
 * Checks that the cursor identifies the expected resume position.
 *
 * @param cursor - Cursor from the generated page.
 * @param position - Expected position, or null for the final page.
 * @returns No value.
 * @throws Fails if a required cursor is missing or the decoded position differs.
 */
const expectCursor = (cursor: string | null, position: TranscriptPosition | null): void => {
  if (position === null) {
    expect(cursor).toBeNull()
    return
  }
  expect(cursor).not.toBeNull()
  if (cursor === null) {
    throw new Error('Expected a continuation cursor.')
  }
  expect(decodeTranscriptCursor(cursor)).toStrictEqual({
    version: 1,
    transcriptId,
    position,
  })
}

/**
 * Follow actual cursors and reassemble fragments per segment to detect missing or duplicate text.
 *
 * @param data - Original transcript to traverse.
 * @returns No value.
 * @throws Fails if pagination exceeds its bounds or does not reconstruct the original segments.
 */
const expectCompleteTraversal = (data: TranscriptData): void => {
  const before = structuredClone(data)
  const pieces: TranscriptPageSegment[][] = data.segments.map(() => [])
  let position: TranscriptPosition = { segmentIndex: 0, textOffset: 0 }
  let finished = false

  for (let pageIndex = 0; pageIndex < 100; pageIndex += 1) {
    const page = requirePage(data, position)
    expect(page).toMatchObject({
      videoId: data.videoId,
      language: data.language,
      subtitleType: data.subtitleType,
    })
    expect(page.segments.length).toBeGreaterThan(0)

    for (const [offset, item] of page.segments.entries()) {
      const index = position.segmentIndex + offset
      const destination = pieces[index]
      if (destination === undefined) {
        throw new Error('The page returned an extra segment.')
      }
      destination.push(item)
    }

    if (page.nextCursor === null) {
      finished = true
      break
    }
    const next = decodeTranscriptCursor(page.nextCursor)
    if (next === null) {
      throw new Error('The page returned an invalid cursor.')
    }
    expect(next.transcriptId).toBe(transcriptId)
    expect(
      next.position.segmentIndex > position.segmentIndex ||
        (next.position.segmentIndex === position.segmentIndex &&
          next.position.textOffset > position.textOffset),
    ).toBe(true)

    const nextSegment = data.segments[next.position.segmentIndex]
    expect(nextSegment).toBeDefined()
    if (next.position.textOffset > 0) {
      if (nextSegment === undefined || nextSegment.text === null) {
        throw new Error('A text offset must reference readable text.')
      }
      expect(next.position.textOffset).toBeLessThan(nextSegment.text.length)
      expect(segmenter.segment(nextSegment.text).containing(next.position.textOffset)?.index).toBe(
        next.position.textOffset,
      )
    }
    position = next.position
  }

  expect(finished).toBe(true)
  deepStrictEqual(data, before)
  for (const [index, original] of data.segments.entries()) {
    const items = pieces[index] ?? []
    if (items.length === 1) {
      // Compare text, timestamps and the presence of error and partial fields on ordinary segments.
      deepStrictEqual(items[0], original)
      continue
    }
    expect(items.length).toBeGreaterThan(1)
    for (const item of items) {
      expect(typeof item.text).toBe('string')
      deepStrictEqual(item, { ...original, text: item.text, partial: true })
    }
    expect(items.map((item) => item.text).join('')).toBe(original.text)
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('buildTranscriptPage', () => {
  it.each(
    caseRows(cases.basic, {
      empty: {
        data: transcript([]),
        position: { segmentIndex: 0, textOffset: 0 },
        expected: { ...metadata, segments: [], nextCursor: null },
      },
      automatic: {
        data: {
          ...transcript([normal('字幕')]),
          language: null,
          subtitleType: 'automatic' as const,
        },
        position: { segmentIndex: 0, textOffset: 0 },
        expected: {
          ...metadata,
          language: null,
          subtitleType: 'automatic',
          segments: [normal('字幕')],
          nextCursor: null,
        },
      },
      mixed: {
        data: transcript([normal('same'), normal('same', 1), normal('', 2), unreadable]),
        position: { segmentIndex: 0, textOffset: 0 },
        expected: {
          ...metadata,
          segments: [normal('same'), normal('same', 1), normal('', 2), unreadable],
          nextCursor: null,
        },
      },
      suffix: {
        data: transcript([normal('first'), normal('second', 1)]),
        position: { segmentIndex: 1, textOffset: 0 },
        expected: { ...metadata, segments: [normal('second', 1)], nextCursor: null },
      },
      resumed: {
        data: transcript([normal('😀rest')]),
        position: { segmentIndex: 0, textOffset: 2 },
        expected: {
          ...metadata,
          segments: [{ ...normal('rest'), partial: true }],
          nextCursor: null,
        },
      },
    }),
  )('$name', ({ data: { data, position, expected } }) => {
    expect(requirePage(data, position)).toStrictEqual(expected)
  })

  // With this metadata and these timestamps a terminal page has 140 characters outside its text.
  // A page with a cursor for the next segment has 288. An intermediate fragment has 308 under these conditions.
  it.each(
    caseRows(cases.boundary, {
      terminalExact: {
        data: transcript([normal('a'.repeat(49_860))]),
        expected: [normal('a'.repeat(49_860))],
        next: null,
        count: 50_000,
      },
      terminalOver: {
        data: transcript([normal('a'.repeat(49_861))]),
        expected: [{ ...normal('a'.repeat(49_692)), partial: true }],
        next: { segmentIndex: 0, textOffset: 49_692 },
        count: 50_000,
      },
      cursorExact: {
        data: transcript([normal('a'.repeat(49_712)), normal('b'.repeat(60_000), 1)]),
        expected: [normal('a'.repeat(49_712))],
        next: { segmentIndex: 1, textOffset: 0 },
        count: 50_000,
      },
      cursorOver: {
        data: transcript([normal('a'.repeat(49_713)), normal('b'.repeat(60_000), 1)]),
        expected: [{ ...normal('a'.repeat(49_692)), partial: true }],
        next: { segmentIndex: 0, textOffset: 49_692 },
        count: 50_000,
      },
      terminalRescue: {
        data: transcript([normal('a'.repeat(49_713)), normal('')]),
        expected: [normal('a'.repeat(49_713)), normal('')],
        next: null,
        count: 49_897,
      },
      acceptedPrefix: {
        data: transcript([normal('a'), normal('b'.repeat(49_700)), normal('c'.repeat(1_000))]),
        expected: [normal('a')],
        next: { segmentIndex: 1, textOffset: 0 },
        count: 289,
      },
      ordinary: {
        data: transcript([
          normal('a'.repeat(30_000)),
          normal('b'.repeat(30_000)),
          normal('c'.repeat(30_000)),
        ]),
        expected: [normal('a'.repeat(30_000))],
        next: { segmentIndex: 1, textOffset: 0 },
        count: 30_288,
      },
      hugeAfterNormal: {
        data: transcript([normal('abc'), normal('b'.repeat(60_000), 1)]),
        expected: [normal('abc')],
        next: { segmentIndex: 1, textOffset: 0 },
        count: 291,
      },
    }),
  )('$name', ({ data: { data, expected, next, count } }) => {
    const page = requirePage(data)
    expect(page.segments).toStrictEqual(expected)
    expectCursor(page.nextCursor, next)
    expect(countPage(page)).toBe(count)
  })

  it.each(
    caseRows(cases.traversal, {
      ascii: transcript([normal('a'.repeat(120_000))]),
      escaped: transcript([normal('"\\\n\t'.repeat(15_000))]),
      crlf: transcript([normal('\r\n'.repeat(15_000))]),
      family: transcript([normal('👨‍👩‍👧‍👦'.repeat(60_000))]),
      combining: transcript([normal('e\u0301'.repeat(60_000))]),
      prepend: transcript([normal('\u0301' + '\u0600a'.repeat(60_000) + '\u0600')]),
      surrogate: transcript([normal('\ud800'.repeat(10_000))]),
      mixed: transcript([
        normal('start'),
        { ...unreadable, text: 'e\u0301👨‍👩‍👧‍👦\r\n'.repeat(20_000) },
        unreadable,
        normal('', 3),
        normal('end', 4),
      ]),
      many: transcript(Array.from({ length: 10_000 }, (_, index) => normal('abc', index))),
    }),
  )('$name', ({ data }) => {
    expectCompleteTraversal(data)
  })

  it.each(
    caseRows(cases.impossible, {
      metadataEmpty: { ...transcript([]), language: 'x'.repeat(50_000) },
      metadataText: { ...transcript([normal('a')]), language: 'x'.repeat(50_000) },
      nullError: transcript([{ ...unreadable, error: { message: 'x'.repeat(50_000) } }]),
      emptyError: transcript([{ ...unreadable, text: '', error: { message: 'x'.repeat(50_000) } }]),
      textError: transcript([{ ...unreadable, text: 'a', error: { message: 'x'.repeat(50_000) } }]),
    }),
  )('$name', ({ data }) => {
    expect(buildTranscriptPage(data, transcriptId)).toBeNull()
  })

  it.each(
    caseRows(cases.invalid, {
      negativeIndex: { data: transcript([normal('abc')]), index: -1, offset: 0 },
      fractionalIndex: { data: transcript([normal('abc')]), index: 0.5, offset: 0 },
      nanIndex: { data: transcript([normal('abc')]), index: Number.NaN, offset: 0 },
      infiniteIndex: { data: transcript([normal('abc')]), index: Infinity, offset: 0 },
      unsafeIndex: {
        data: transcript([normal('abc')]),
        index: Number.MAX_SAFE_INTEGER + 1,
        offset: 0,
      },
      missingIndex: { data: transcript([normal('abc')]), index: 1, offset: 0 },
      emptyIndex: { data: transcript([]), index: 1, offset: 0 },
      negativeOffset: { data: transcript([normal('abc')]), index: 0, offset: -1 },
      fractionalOffset: { data: transcript([normal('abc')]), index: 0, offset: 0.5 },
      nanOffset: { data: transcript([normal('abc')]), index: 0, offset: Number.NaN },
      infiniteOffset: { data: transcript([normal('abc')]), index: 0, offset: Infinity },
      unsafeOffset: {
        data: transcript([normal('abc')]),
        index: 0,
        offset: Number.MAX_SAFE_INTEGER + 1,
      },
      pastEnd: { data: transcript([normal('abc')]), index: 0, offset: 4 },
      end: { data: transcript([normal('abc')]), index: 0, offset: 3 },
      emoji: { data: transcript([normal('😀x')]), index: 0, offset: 1 },
      accent: { data: transcript([normal('e\u0301x')]), index: 0, offset: 1 },
      nullOffset: { data: transcript([unreadable]), index: 0, offset: 1 },
      emptyOffset: { data: transcript([normal('')]), index: 0, offset: 1 },
    }),
  )('$name', ({ data: { data, index, offset } }) => {
    expect(() =>
      buildTranscriptPage(data, transcriptId, { segmentIndex: index, textOffset: offset }),
    ).toThrow(RangeError)
  })

  it(caseTitle(cases.deadlineAtEntry), () => {
    const readSegments = vi.fn(() => [normal('字幕')])
    const data = {
      ...metadata,
      /**
       * Observes reads of the transcript's segments.
       *
       * @returns The segments supplied by the read spy.
       */
      get segments() {
        return readSegments()
      },
    }
    const reason = new Error('Deadline reached.')
    throws(
      () =>
        buildTranscriptPage(data, transcriptId, undefined, () => {
          throw reason
        }),
      (cause: unknown) => cause === reason,
    )
    expect(readSegments).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.deadlineDuringCounting), () => {
    const count = vi.spyOn(characterCount, 'countTranscriptJsonCharacters')
    const checkDeadline = vi.fn(() => {})
    const data = transcript([normal('a'.repeat(49_999))])
    const page = buildTranscriptPage(data, transcriptId, undefined, checkDeadline)

    expect(page?.segments[0]?.partial).toBe(true)
    const counted = new Set<string>()
    for (const [value, , check] of count.mock.calls) {
      expect(check).toBe(checkDeadline)
      if ('segments' in value) {
        counted.add(value.segments.length === 0 ? 'frame' : 'page')
      } else {
        counted.add(value.partial === true ? 'fragment' : 'segment')
      }
    }
    expect(counted).toStrictEqual(new Set(['frame', 'segment', 'fragment', 'page']))
  })

  it(caseTitle(cases.deadlineAfterSegment), () => {
    let expired = false
    const count = characterCount.countTranscriptJsonCharacters
    vi.spyOn(characterCount, 'countTranscriptJsonCharacters').mockImplementation(
      (value, limit, checkDeadline) => {
        const size = count(value, limit, checkDeadline)
        if ('text' in value && value.text === null) {
          expired = true
        }
        return size
      },
    )
    const data = transcript([{ ...unreadable, error: { message: 'x'.repeat(50_000) } }])
    const reason = new Error('Deadline reached.')
    throws(
      () =>
        buildTranscriptPage(data, transcriptId, undefined, () => {
          if (expired) {
            throw reason
          }
        }),
      (cause: unknown) => cause === reason,
    )
  })

  it.each(caseRows(cases.deadlineDuringSearch, { first: 'first', last: 'last' } as const))(
    '$name',
    ({ data: when }) => {
      // For a candidate at the text end, skip fragment counting and continue or finish the search.
      const data = transcript([
        { ...unreadable, text: 'a', error: { message: 'x'.repeat(50_000) } },
      ])
      const slice = textSlice.sliceTranscriptText
      let expired = false
      vi.spyOn(textSlice, 'sliceTranscriptText').mockImplementation((text, offset, maxChars) => {
        expect(expired).toBe(false)
        const result = slice(text, offset, maxChars)
        if (maxChars < 50_000 && (when === 'first' || maxChars === 1)) {
          expired = true
        }
        return result
      })
      const reason = new Error('Deadline reached.')
      throws(
        () =>
          buildTranscriptPage(data, transcriptId, undefined, () => {
            if (expired) {
              throw reason
            }
          }),
        (cause: unknown) => cause === reason,
      )
    },
  )

  it(caseTitle(cases.isolated), () => {
    const error = Object.freeze({ message: 'Unreadable time.' })
    const source = Object.freeze({ startSeconds: null, endSeconds: 2, text: 'abc', error })
    const data = Object.freeze(transcript(Object.freeze([source])))
    const before = structuredClone(data)
    const page = requirePage(data)
    const returned = page.segments[0]
    if (returned === undefined || returned.error === undefined) {
      throw new Error('Expected a copied segment with an error.')
    }

    expect(returned).not.toBe(source)
    expect(returned.error).not.toBe(error)
    expect(page.segments).not.toBe(data.segments)
    expect(Reflect.set(returned.error, 'message', 'Changed error.')).toBe(true)
    expect(Reflect.set(returned, 'text', 'Changed text.')).toBe(true)
    expect(Reflect.set(page, 'language', 'en')).toBe(true)
    expect(Reflect.set(page.segments, '0', normal('Replacement.'))).toBe(true)

    expect(data).toStrictEqual(before)
    expect(requirePage(data)).toStrictEqual({ ...before, nextCursor: null })
  })

  it(caseTitle(cases.resumedFailure), () => {
    const data = transcript([
      normal('first'),
      { ...unreadable, error: { message: 'x'.repeat(50_000) } },
    ])
    const page = requirePage(data)
    expect(page.segments).toStrictEqual([normal('first')])
    expectCursor(page.nextCursor, { segmentIndex: 1, textOffset: 0 })
    // Use this page with a continuation cursor to verify that rereading produces the identical page and cursor.
    expect(buildTranscriptPage(data, transcriptId)).toStrictEqual(page)
    expect(buildTranscriptPage(data, transcriptId, { segmentIndex: 1, textOffset: 0 })).toBeNull()
  })
})
