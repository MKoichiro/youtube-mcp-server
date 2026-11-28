import { throws } from 'node:assert/strict'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createTranscriptStore,
  MAX_STORED_TRANSCRIPTS,
  MAX_TRANSCRIPT_STORE_BYTES,
  TRANSCRIPT_STORE_TTL_MS,
} from '#src/tools/getVideoTranscript/createTranscriptStore'
import type { TranscriptData } from '#src/tools/getVideoTranscript/transcriptData'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createTranscriptStoreSuite } from '#test/cases/unit/tools/getVideoTranscript/createTranscriptStore'

const cases = createTranscriptStoreSuite.cases
const ttl = 1_800_000
const capacity = 67_108_864
const halfCapacity = 33_554_432
/**
 * Builds a reproducible transcript UUID for a numbered fixture.
 *
 * @param index - Numeric suffix to place in the UUID.
 * @returns A UUID v4 string.
 */
const id = (index: number): string => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
/**
 * Builds a transcript with a single timed segment.
 *
 * @param text - Body of the fixture segment, defaulting to an empty string.
 * @returns The complete transcript fixture.
 */
const transcript = (text = ''): TranscriptData => ({
  videoId: 'dQw4w9WgXcQ',
  language: 'ja',
  subtitleType: 'manual',
  segments: [{ startSeconds: 0, endSeconds: 1, text }],
})

/**
 * Constructs a transcript of a known serialized byte size. With fixed metadata and timestamps the
 * empty-text JSON is 122 bytes, measured independently of the application.
 *
 * @param bytes - Desired byte count including the fixed metadata.
 * @returns The transcript padded to the requested size.
 * @throws A RangeError if the requested size is smaller than the fixed JSON overhead.
 */
const sizedTranscript = (bytes: number): TranscriptData => transcript('a'.repeat(bytes - 122))

/**
 * Creates a deadline that tests can expire at a chosen point.
 *
 * @returns The controls for expiring, checking, and recognizing its reason.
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
     * Checks whether the test deadline expired.
     *
     * @returns No value.
     * @throws Throws the fixture's reason after expiration.
     */
    check: () => controller.signal.throwIfAborted(),
    /**
     * Checks that an exception is the original deadline reason.
     *
     * @param cause - Caught exception to compare by identity.
     * @returns True for this deadline's reason.
     */
    isReason: (cause: unknown) => cause === reason,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

// Create large inputs inside individual tests and run those tests serially within the file.
describe('createTranscriptStore', { concurrent: false }, () => {
  it(caseTitle(cases.limits), () => {
    expect(TRANSCRIPT_STORE_TTL_MS).toBe(1_800_000)
    expect(MAX_STORED_TRANSCRIPTS).toBe(100)
    expect(MAX_TRANSCRIPT_STORE_BYTES).toBe(67_108_864)
    expect(Buffer.byteLength(JSON.stringify(transcript()), 'utf8')).toBe(122)
  })

  it.each(
    caseRows(cases.basic, {
      normal: transcript('字幕'),
      empty: { ...transcript(), segments: [] },
      error: {
        ...transcript(),
        language: null,
        subtitleType: 'automatic' as const,
        segments: [
          {
            startSeconds: null,
            endSeconds: 1,
            text: null,
            error: { message: 'Unreadable cue.' },
          },
        ],
      },
    }),
  )('$name', ({ data }) => {
    const store = createTranscriptStore()

    expect(store.save(id(1), data)).toBe(true)
    const saved = store.peek(id(1))
    expect(saved).toStrictEqual(data)
    expect(saved).not.toBe(data)
    expect(store.peek(id(1))).toBe(saved)
  })

  it(caseTitle(cases.missing), () => {
    const store = createTranscriptStore(() => 0)

    expect(store.peek(id(1))).toBeNull()
    expect(store.touch(id(1))).toBe(false)
    expect(store.save(id(2), transcript())).toBe(true)
    expect(store.peek(id(1))).toBeNull()
    expect(store.touch(id(1))).toBe(false)
    expect(store.peek(id(2))).not.toBeNull()
  })

  it(caseTitle(cases.isolated), () => {
    const input = {
      videoId: 'dQw4w9WgXcQ',
      language: 'ja',
      subtitleType: 'manual' as const,
      segments: [
        { startSeconds: 0, endSeconds: 1, text: 'normal' },
        { startSeconds: null, endSeconds: 2, text: 'error', error: { message: 'Bad time.' } },
      ],
    }
    const before = structuredClone(input)
    const store = createTranscriptStore(() => 0)
    expect(store.save(id(1), input)).toBe(true)
    const saved = store.peek(id(1))
    const first = saved?.segments[0]
    const second = saved?.segments[1]
    if (saved === null || first === undefined || second?.error === undefined) {
      throw new Error('Expected both copied segments.')
    }

    expect(saved).not.toBe(input)
    expect(saved.segments).not.toBe(input.segments)
    expect(first).not.toBe(input.segments[0])
    expect(second).not.toBe(input.segments[1])
    expect(second.error).not.toBe(input.segments[1]?.error)
    for (const value of [saved, saved.segments, first, second, second.error]) {
      expect(Object.isFrozen(value)).toBe(true)
    }
    for (const value of [input, input.segments, ...input.segments, input.segments[1]?.error]) {
      expect(Object.isFrozen(value)).toBe(false)
    }
    expect(Object.hasOwn(first, 'error')).toBe(false)
    expect(Reflect.set(saved, 'language', 'en')).toBe(false)
    expect(Reflect.set(saved.segments, '0', input.segments[1])).toBe(false)
    expect(Reflect.set(first, 'text', 'changed')).toBe(false)
    expect(Reflect.set(second.error, 'message', 'changed')).toBe(false)

    input.videoId = 'changed'
    const inputFirst = input.segments[0]
    const inputError = input.segments[1]?.error
    if (inputFirst === undefined || inputError === undefined) {
      throw new Error('Expected mutable input segments.')
    }
    inputFirst.text = 'changed'
    inputError.message = 'changed'
    input.segments.length = 0
    expect(store.peek(id(1))).toStrictEqual(before)
  })

  it(caseTitle(cases.frozenInput), () => {
    const input = Object.freeze({
      ...transcript(),
      segments: Object.freeze([Object.freeze({ startSeconds: 0, endSeconds: 1, text: '' })]),
    })
    const store = createTranscriptStore(() => 0)

    expect(store.save(id(1), input)).toBe(true)
    expect(store.peek(id(1))).toStrictEqual(input)
    expect(store.peek(id(1))?.segments).not.toBe(input.segments)
  })

  it(caseTitle(cases.independent), () => {
    const first = createTranscriptStore(() => 0)
    const second = createTranscriptStore(() => 0)

    first.save(id(1), transcript('first'))
    expect(second.peek(id(1))).toBeNull()
    expect(second.save(id(1), transcript('second'))).toBe(true)
    expect(first.peek(id(1))?.segments[0]?.text).toBe('first')
    expect(second.peek(id(1))?.segments[0]?.text).toBe('second')
  })

  it.each(
    caseRows(cases.expiry, {
      immediate: { elapsed: 0, valid: true },
      before: { elapsed: ttl - 1, valid: true },
      exact: { elapsed: ttl, valid: false },
      after: { elapsed: ttl + 1, valid: false },
    }),
  )('$name', ({ data: { elapsed, valid } }) => {
    let now = 123
    const store = createTranscriptStore(() => now)
    store.save(id(1), transcript())
    now += elapsed

    expect(store.peek(id(1)) !== null).toBe(valid)
  })

  it(caseTitle(cases.peekDoesNotRefresh), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    store.save(id(1), transcript())
    now = ttl - 1
    expect(store.peek(id(1))).not.toBeNull()
    expect(store.peek(id(1))).not.toBeNull()
    now = ttl
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.touchRefreshes), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    store.save(id(1), transcript())
    now = ttl - 1
    expect(store.touch(id(1))).toBe(true)
    now = ttl
    expect(store.peek(id(1))).not.toBeNull()
    now = 2 * ttl - 2
    expect(store.peek(id(1))).not.toBeNull()
    now = 2 * ttl - 1
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.expiredTouch), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    store.save(id(1), transcript())
    now = ttl

    expect(store.touch(id(1))).toBe(false)
    expect(store.peek(id(1))).toBeNull()
    now += 1
    expect(store.touch(id(1))).toBe(false)
  })

  it(caseTitle(cases.deadlineAtEntry), () => {
    const deadline = requestDeadline()
    const readSegments = vi.fn(() => [])
    const input = {
      ...transcript(),
      /**
       * Records whether a rejected save reads the segments.
       *
       * @returns The segments supplied by the read spy.
       */
      get segments() {
        return readSegments()
      },
    }
    const store = createTranscriptStore()
    deadline.expire()

    throws(() => store.save(id(1), input, deadline.check), deadline.isReason)
    expect(readSegments).not.toHaveBeenCalled()
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.deadlineDuringCopy), () => {
    const deadline = requestDeadline()
    const readSecond = vi.fn(() => 'second')
    const input = {
      ...transcript(),
      segments: [
        {
          startSeconds: 0,
          endSeconds: 1,
          /**
           * Expires the deadline while the first segment is copied.
           *
           * @returns The first segment's text.
           */
          get text() {
            deadline.expire()
            return 'first'
          },
        },
        {
          startSeconds: 1,
          endSeconds: 2,
          /**
           * Records access to the second segment.
           *
           * @returns The text provided by the second read spy.
           */
          get text() {
            return readSecond()
          },
        },
      ],
    }
    const store = createTranscriptStore()

    throws(() => store.save(id(1), input, deadline.check), deadline.isReason)
    expect(readSecond).not.toHaveBeenCalled()
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.deadlineBeforeJson), () => {
    const deadline = requestDeadline()
    const input = {
      ...transcript(),
      /**
       * Expires the deadline when metadata is read.
       *
       * @returns The fixture language after expiration.
       */
      get language() {
        deadline.expire()
        return 'ja'
      },
    }
    const store = createTranscriptStore()
    const stringify = vi.spyOn(JSON, 'stringify')

    throws(() => store.save(id(1), input, deadline.check), deadline.isReason)
    expect(stringify).not.toHaveBeenCalled()
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.deadlineAfterJson), () => {
    const deadline = requestDeadline()
    const store = createTranscriptStore()
    const input = transcript()
    const json = JSON.stringify(input)
    vi.spyOn(JSON, 'stringify').mockImplementationOnce(() => {
      deadline.expire()
      return json
    })
    const byteLength = vi.spyOn(Buffer, 'byteLength')

    throws(() => store.save(id(1), input, deadline.check), deadline.isReason)
    expect(byteLength).not.toHaveBeenCalled()
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.deadlineOnOversize), () => {
    const deadline = requestDeadline()
    const store = createTranscriptStore()
    vi.spyOn(Buffer, 'byteLength').mockImplementationOnce(() => {
      deadline.expire()
      return capacity + 1
    })

    throws(() => store.save(id(1), transcript(), deadline.check), deadline.isReason)
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.deadlineBeforeEviction), () => {
    const deadline = requestDeadline()
    const now = vi.fn(() => 0)
    const store = createTranscriptStore(now)
    for (let index = 1; index <= 100; index += 1) {
      store.save(id(index), transcript())
    }
    store.touch(id(1))
    now.mockImplementationOnce(() => {
      deadline.expire()
      return 0
    })

    throws(() => store.save(id(101), transcript(), deadline.check), deadline.isReason)
    expect(store.peek(id(101))).toBeNull()
    for (let index = 1; index <= 100; index += 1) {
      expect(store.peek(id(index))).not.toBeNull()
    }
    expect(store.save(id(102), transcript())).toBe(true)
    expect(store.peek(id(1))).not.toBeNull()
    expect(store.peek(id(2))).toBeNull()
  })

  it.each(caseRows(cases.deadlineBeforeTouch, { expiry: 'expiry', order: 'order' } as const))(
    '$name',
    ({ data }) => {
      const deadline = requestDeadline()
      const now = vi.fn(() => 0)
      const store = createTranscriptStore(now)
      for (let index = 1; index <= 100; index += 1) {
        store.save(id(index), transcript())
      }
      now.mockImplementationOnce(() => {
        deadline.expire()
        return ttl - 1
      })

      throws(() => store.touch(id(1), deadline.check), deadline.isReason)
      now.mockReturnValue(ttl - 1)
      expect(store.peek(id(1))).not.toBeNull()
      if (data === 'expiry') {
        now.mockReturnValue(ttl)
      } else {
        expect(store.save(id(101), transcript())).toBe(true)
        expect(store.peek(id(2))).not.toBeNull()
      }
      expect(store.peek(id(1))).toBeNull()
    },
  )

  it(caseTitle(cases.duplicate), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    store.save(id(1), transcript('original'))
    now = ttl - 1

    expect(() => store.save(id(1), transcript('replacement'))).toThrow(Error)
    expect(store.peek(id(1))?.segments[0]?.text).toBe('original')
    now = ttl
    expect(store.peek(id(1))).toBeNull()
  })

  it(caseTitle(cases.countAndPeek), () => {
    const store = createTranscriptStore(() => 0)
    for (let index = 1; index <= 100; index += 1) {
      expect(store.save(id(index), transcript())).toBe(true)
    }
    for (let index = 1; index <= 100; index += 1) {
      expect(store.peek(id(index))).not.toBeNull()
    }
    expect(store.peek(id(1))).not.toBeNull()
    store.save(id(101), transcript())

    expect(store.peek(id(1))).toBeNull()
    for (let index = 2; index <= 101; index += 1) {
      expect(store.peek(id(index))).not.toBeNull()
    }
  })

  it(caseTitle(cases.touchOrder), () => {
    const store = createTranscriptStore(() => 0)
    for (let index = 1; index <= 100; index += 1) {
      store.save(id(index), transcript())
    }
    expect(store.touch(id(1))).toBe(true)
    store.save(id(101), transcript())

    expect(store.peek(id(1))).not.toBeNull()
    expect(store.peek(id(2))).toBeNull()
    expect(store.peek(id(101))).not.toBeNull()
  })

  it(caseTitle(cases.duplicateOrder), () => {
    const store = createTranscriptStore(() => 0)
    for (let index = 1; index <= 100; index += 1) {
      store.save(id(index), transcript())
    }
    expect(() => store.save(id(1), transcript('replacement'))).toThrow(Error)
    store.save(id(101), transcript())

    expect(store.peek(id(1))).toBeNull()
    expect(store.peek(id(2))).not.toBeNull()
  })

  it(caseTitle(cases.expiredCount), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    for (let index = 1; index <= 100; index += 1) {
      store.save(id(index), transcript())
    }
    now = 1
    store.touch(id(1))
    now = ttl
    for (let index = 101; index <= 199; index += 1) {
      store.save(id(index), transcript())
    }

    expect(store.peek(id(1))).not.toBeNull()
    expect(store.peek(id(2))).toBeNull()
    for (let index = 101; index <= 199; index += 1) {
      expect(store.peek(id(index))).not.toBeNull()
    }
  })

  it(caseTitle(cases.exactBytes), () => {
    const store = createTranscriptStore(() => 0)

    expect(store.save(id(1), sizedTranscript(capacity))).toBe(true)
    expect(store.peek(id(1))?.segments[0]?.text?.length).toBe(capacity - 122)
    expect(store.save(id(2), transcript())).toBe(true)
    expect(store.peek(id(1))).toBeNull()
    expect(store.peek(id(2))).not.toBeNull()
  })

  it(caseTitle(cases.oversized), () => {
    const store = createTranscriptStore(() => 0)
    for (let index = 1; index <= 100; index += 1) {
      store.save(id(index), transcript())
    }

    expect(store.save(id(101), sizedTranscript(capacity + 1))).toBe(false)
    expect(store.peek(id(101))).toBeNull()
    for (let index = 1; index <= 100; index += 1) {
      expect(store.peek(id(index))).not.toBeNull()
    }
    expect(store.save(id(102), transcript())).toBe(true)
    expect(store.peek(id(1))).toBeNull()
    expect(store.peek(id(2))).not.toBeNull()
  })

  it(caseTitle(cases.totalBytes), () => {
    const store = createTranscriptStore(() => 0)
    const half = sizedTranscript(halfCapacity)
    expect(store.save(id(1), half)).toBe(true)
    expect(store.save(id(2), half)).toBe(true)
    expect(store.peek(id(1))).not.toBeNull()
    expect(store.peek(id(2))).not.toBeNull()
    store.touch(id(1))
    store.save(id(3), transcript())

    expect(store.peek(id(1))).not.toBeNull()
    expect(store.peek(id(2))).toBeNull()
    expect(store.peek(id(3))).not.toBeNull()
  })

  it(caseTitle(cases.expiredBytes), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    const half = sizedTranscript(halfCapacity)
    store.save(id(1), half)
    now = 1
    store.save(id(2), half)
    now = ttl
    expect(store.save(id(3), half)).toBe(true)

    expect(store.peek(id(1))).toBeNull()
    expect(store.peek(id(2))).not.toBeNull()
    expect(store.peek(id(3))).not.toBeNull()
  })

  it.each(
    caseRows(cases.byteEncoding, {
      unicode: { data: transcript('あ😀'), bytes: 129 },
      escapes: { data: transcript('"\n\\\0\ud800'), bytes: 140 },
      metadata: {
        data: { ...transcript(), language: '日本語', subtitleType: 'automatic' as const },
        bytes: 132,
      },
      error: {
        data: {
          ...transcript(),
          segments: [
            { startSeconds: null, endSeconds: 1, text: null, error: { message: '失敗\n' } },
          ],
        },
        bytes: 158,
      },
    }),
  )('$name', ({ data: { data, bytes } }) => {
    expect(Buffer.byteLength(JSON.stringify(data), 'utf8')).toBe(bytes)
    const store = createTranscriptStore(() => 0)
    // Leave one byte less space than the expected UTF-8 size.
    store.save(id(1), sizedTranscript(capacity - bytes + 1))
    expect(store.save(id(2), data)).toBe(true)

    expect(store.peek(id(1))).toBeNull()
    expect(store.peek(id(2))).toStrictEqual(data)
  })
})
