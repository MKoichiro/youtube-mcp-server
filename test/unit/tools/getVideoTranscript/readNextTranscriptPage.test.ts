import { throws } from 'node:assert/strict'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import * as pageBuilder from '#src/tools/getVideoTranscript/buildTranscriptPage'
import {
  createTranscriptStore,
  TRANSCRIPT_STORE_TTL_MS,
  type TranscriptStore,
} from '#src/tools/getVideoTranscript/createTranscriptStore'
import { readNextTranscriptPage } from '#src/tools/getVideoTranscript/readNextTranscriptPage'
import * as cursorCodec from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import type { TranscriptData } from '#src/tools/getVideoTranscript/transcriptData'
import type { TranscriptPageResult } from '#src/tools/getVideoTranscript/transcriptPageResult'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readNextTranscriptPageSuite } from '#test/cases/unit/tools/getVideoTranscript/readNextTranscriptPage'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = readNextTranscriptPageSuite.cases
const transcriptId = 'dc48acd6-925c-4f2b-841c-53c4a159ba82'
const metadata = { videoId: 'dQw4w9WgXcQ', language: 'ja', subtitleType: 'manual' } as const
/**
 * Encodes a position in the fixture transcript.
 *
 * @param segmentIndex - Zero-based segment index, defaulting to zero.
 * @param textOffset - UTF-16 offset in the segment, defaulting to zero.
 * @returns The continuation cursor.
 * @throws A ZodError for an invalid index or offset.
 */
const cursor = (segmentIndex = 0, textOffset = 0): string =>
  cursorCodec.encodeTranscriptCursor({
    version: 1,
    transcriptId,
    position: { segmentIndex, textOffset },
  })

/**
 * Builds a transcript containing one segment.
 *
 * @param text - Text of the segment. Null creates a segment with a missing-text error.
 * @returns The complete transcript fixture.
 */
const transcript = (text: string | null): TranscriptData => ({
  ...metadata,
  segments: [
    text === null
      ? { startSeconds: null, endSeconds: 1, text, error: { message: 'Missing text.' } }
      : { startSeconds: 0, endSeconds: 1, text },
  ],
})

/**
 * Creates a store that records continuation operations in order.
 *
 * @param data - Transcript to return, or null for an unavailable result.
 * @returns The observed store and its operation history.
 */
const observeStore = (data: TranscriptData | null) => {
  const operations: [string, string][] = []
  const store: TranscriptStore = {
    /**
     * Detects an unexpected write during a continuation.
     *
     * @returns Never returns normally.
     * @throws Throws when a continuation attempts to save.
     */
    save: () => {
      throw new Error('Unexpected save during a continued read.')
    },
    /**
     * Records the lookup without updating recency.
     *
     * @param id - ID passed by the continuation reader.
     * @returns The arranged transcript or null.
     */
    peek: (id) => {
      operations.push(['peek', id])
      return data
    },
    /**
     * Records successful use of the transcript.
     *
     * @param id - ID passed by the continuation reader.
     * @returns True to simulate a successful update.
     */
    touch: (id) => {
      operations.push(['touch', id])
      return true
    },
  }
  return { store, operations }
}

/**
 * Checks the error returned for a failed continuation.
 *
 * @param result - Actual continuation result.
 * @param expected - Expected error name, code, and parameters.
 * @returns No value.
 * @throws Fails if the result has the wrong failure or error details.
 */
const expectPageFailure = (
  result: TranscriptPageResult,
  expected: Pick<AppError, 'name' | 'code' | 'params'>,
) => {
  const error = expectFailureResult(result)
  expect(result).toStrictEqual({ ok: false, error })
  expect(error).toBeInstanceOf(AppError)
  expect({ name: error.name, code: error.code, params: error.params }).toStrictEqual(expected)
  expect(error.cause).toBeUndefined()
}

/**
 * Creates a test-controlled deadline and distinct abort reason.
 *
 * @returns Controls for expiring and checking the deadline and recognizing its reason.
 */
const requestDeadline = () => {
  const controller = new AbortController()
  const reason = new Error('Request deadline reached.')
  return {
    /**
     * Expires this test deadline.
     *
     * @returns No value.
     */
    expire: () => controller.abort(reason),
    /**
     * Checks whether the test deadline has expired.
     *
     * @returns No value.
     * @throws Throws the original abort reason after expiration.
     */
    check: () => controller.signal.throwIfAborted(),
    /**
     * Tests whether an exception came from this deadline.
     *
     * @param cause - Exception to compare by identity.
     * @returns True only for this deadline's abort reason.
     */
    isReason: (cause: unknown) => cause === reason,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('readNextTranscriptPage', () => {
  it(caseTitle(cases.malformed), () => {
    const { store, operations } = observeStore(transcript('abc'))

    expectPageFailure(readNextTranscriptPage('invalid!', store), {
      name: 'INPUT_INVALID_TRANSCRIPT_CURSOR',
      code: 2006,
      params: {},
    })
    expect(operations).toStrictEqual([])
  })

  it(caseTitle(cases.missing), () => {
    const { store, operations } = observeStore(null)

    expectPageFailure(readNextTranscriptPage(cursor(), store), {
      name: 'TRANSCRIPT_RESULT_UNAVAILABLE',
      code: 3117,
      params: {},
    })
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })

  it.each(
    caseRows(cases.invalidPosition, {
      noSegments: { data: { ...metadata, segments: [] }, index: 0, offset: 0 },
      missingSegment: { data: transcript('a'), index: 1, offset: 0 },
      textEnd: { data: transcript('a'), index: 0, offset: 1 },
      pastText: { data: transcript('a'), index: 0, offset: 2 },
      nullText: { data: transcript(null), index: 0, offset: 1 },
      emptyText: { data: transcript(''), index: 0, offset: 1 },
      surrogate: { data: transcript('😀字'), index: 0, offset: 1 },
      combining: { data: transcript('e\u0301字'), index: 0, offset: 1 },
      joinedEmoji: { data: transcript('👩‍💻字'), index: 0, offset: 2 },
      lineBreak: { data: transcript('\r\n字'), index: 0, offset: 1 },
    }),
  )('$name', ({ data: { data, index, offset } }) => {
    const { store, operations } = observeStore(data)
    expectPageFailure(readNextTranscriptPage(cursor(index, offset), store), {
      name: 'INPUT_INVALID_TRANSCRIPT_CURSOR',
      code: 2006,
      params: {},
    })
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })

  it.each(caseRows(cases.segmentStart, { nullText: transcript(null), emptyText: transcript('') }))(
    '$name',
    ({ data }) => {
      const { store, operations } = observeStore(data)
      expect(readNextTranscriptPage(cursor(), store)).toStrictEqual({
        ok: true,
        data: { ...data, nextCursor: null },
      })
      expect(operations).toStrictEqual([
        ['peek', transcriptId],
        ['touch', transcriptId],
      ])
    },
  )

  it(caseTitle(cases.fragment), () => {
    const following = { startSeconds: 2, endSeconds: 3, text: 'end' }
    const data = {
      ...metadata,
      segments: [
        { startSeconds: 0, endSeconds: 1, text: 'old' },
        { startSeconds: 1, endSeconds: 2, text: '👩‍💻終' },
        following,
      ],
    }
    const { store, operations } = observeStore(data)

    expect(readNextTranscriptPage(cursor(1, 5), store)).toStrictEqual({
      ok: true,
      data: {
        ...metadata,
        segments: [{ startSeconds: 1, endSeconds: 2, text: '終', partial: true }, following],
        nextCursor: null,
      },
    })
    expect(operations).toStrictEqual([
      ['peek', transcriptId],
      ['touch', transcriptId],
    ])
  })

  it(caseTitle(cases.pageLimit), () => {
    const { store, operations } = observeStore({
      ...metadata,
      segments: [
        {
          startSeconds: null,
          endSeconds: null,
          text: null,
          error: { message: 'x'.repeat(50_000) },
        },
      ],
    })
    expectPageFailure(readNextTranscriptPage(cursor(), store), {
      name: 'TRANSCRIPT_PAGE_TOO_LARGE',
      code: 3115,
      params: { limitCharacters: 50_000 },
    })
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })

  it(caseTitle(cases.expiryDuringRead), () => {
    const now = vi.fn(() => 0)
    const store = createTranscriptStore(now)
    store.save(transcriptId, transcript('abc'))
    now.mockReturnValueOnce(TRANSCRIPT_STORE_TTL_MS - 1).mockReturnValue(TRANSCRIPT_STORE_TTL_MS)

    expectPageFailure(readNextTranscriptPage(cursor(), store), {
      name: 'TRANSCRIPT_RESULT_UNAVAILABLE',
      code: 3117,
      params: {},
    })
    expect(store.peek(transcriptId)).toBeNull()
  })

  it(caseTitle(cases.interruptedAtEntry), () => {
    const deadline = requestDeadline()
    const decode = vi.spyOn(cursorCodec, 'decodeTranscriptCursor')
    const { store, operations } = observeStore(null)
    deadline.expire()

    throws(() => readNextTranscriptPage('invalid!', store, deadline.check), deadline.isReason)
    expect(decode).not.toHaveBeenCalled()
    expect(operations).toStrictEqual([])
  })

  it(caseTitle(cases.interruptedDuringDecode), () => {
    const deadline = requestDeadline()
    const { store, operations } = observeStore(null)
    vi.spyOn(cursorCodec, 'decodeTranscriptCursor').mockImplementationOnce(() => {
      deadline.expire()
      return null
    })

    throws(() => readNextTranscriptPage('invalid!', store, deadline.check), deadline.isReason)
    expect(operations).toStrictEqual([])
  })

  it(caseTitle(cases.interruptedDuringLookup), () => {
    const deadline = requestDeadline()
    const { store } = observeStore(null)
    const touch = vi.spyOn(store, 'touch')
    vi.spyOn(store, 'peek').mockImplementationOnce(() => {
      deadline.expire()
      return null
    })

    throws(() => readNextTranscriptPage(cursor(), store, deadline.check), deadline.isReason)
    expect(touch).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.interruptedDuringValidation), () => {
    const deadline = requestDeadline()
    const { store, operations } = observeStore({
      ...metadata,
      /**
       * Expires the deadline during position validation.
       *
       * @returns An empty segment array.
       */
      get segments() {
        deadline.expire()
        return []
      },
    })
    const build = vi.spyOn(pageBuilder, 'buildTranscriptPage')

    throws(() => readNextTranscriptPage(cursor(), store, deadline.check), deadline.isReason)
    expect(build).not.toHaveBeenCalled()
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })

  it(caseTitle(cases.interruptedDuringBuild), () => {
    const deadline = requestDeadline()
    const data = {
      ...transcript('abc'),
      /**
       * Expires the deadline while building the page.
       *
       * @returns The fixture language after expiration.
       */
      get language() {
        deadline.expire()
        return 'ja'
      },
    }
    const { store, operations } = observeStore(data)

    throws(() => readNextTranscriptPage(cursor(), store, deadline.check), deadline.isReason)
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })

  it(caseTitle(cases.sharedDeadline), () => {
    const deadline = requestDeadline()
    const data = transcript('旧字幕')
    const { store, operations } = observeStore(data)
    const build = vi.spyOn(pageBuilder, 'buildTranscriptPage')
    const touch = vi.spyOn(store, 'touch')

    const result = readNextTranscriptPage(cursor(0, 1), store, deadline.check)

    expect(result).toMatchObject({
      ok: true,
      data: { segments: [{ text: '字幕', partial: true }] },
    })
    expect(build).toHaveBeenCalledWith(
      data,
      transcriptId,
      { segmentIndex: 0, textOffset: 1 },
      deadline.check,
    )
    expect(touch).toHaveBeenCalledWith(transcriptId, deadline.check)
    expect(operations).toStrictEqual([
      ['peek', transcriptId],
      ['touch', transcriptId],
    ])
  })

  it(caseTitle(cases.unexpected), () => {
    const { store, operations } = observeStore(transcript('abc'))
    const error = new Error('Unexpected update failure.')
    const failingStore = {
      ...store,
      /**
       * Simulates an unexpected storage failure after page generation.
       *
       * @returns Never returns normally.
       * @throws Throws the fixture's storage error.
       */
      touch: () => {
        throw error
      },
    }

    let thrown: unknown
    try {
      readNextTranscriptPage(cursor(), failingStore)
    } catch (cause) {
      thrown = cause
    }
    expect(thrown).toBe(error)
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })
})
