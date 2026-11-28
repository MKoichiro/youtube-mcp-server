import { throws } from 'node:assert/strict'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import * as pageBuilder from '#src/tools/getVideoTranscript/buildTranscriptPage'
import { createFirstTranscriptPage } from '#src/tools/getVideoTranscript/createFirstTranscriptPage'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { decodeTranscriptCursor } from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import type { TranscriptData } from '#src/tools/getVideoTranscript/transcriptData'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createFirstTranscriptPageSuite } from '#test/cases/unit/tools/getVideoTranscript/createFirstTranscriptPage'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = createFirstTranscriptPageSuite.cases
const metadata = { videoId: 'dQw4w9WgXcQ', language: 'ja', subtitleType: 'manual' } as const
/**
 * Builds a one-second cue fixture.
 *
 * @param text - Subtitle body.
 * @param startSeconds - Start time in seconds, defaulting to zero.
 * @returns The timed segment.
 */
const cue = (text: string, startSeconds = 0) => ({
  startSeconds,
  endSeconds: startSeconds + 1,
  text,
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createFirstTranscriptPage', () => {
  it.each(caseRows(cases.finalPage, { single: [cue('字幕')], empty: [] }))('$name', ({ data }) => {
    const input: TranscriptData = { ...metadata, segments: data }
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save')

    const result = createFirstTranscriptPage(input, store)

    expect(result).toStrictEqual({ ok: true, data: { ...input, nextCursor: null } })
    expect(save).toHaveBeenCalledTimes(1)
    const id = save.mock.calls[0]?.[0]
    if (id === undefined) {
      throw new Error('Expected a saved transcript ID.')
    }
    expect(store.peek(id)).toStrictEqual(input)
  })

  it(caseTitle(cases.distinctSnapshots), () => {
    const store = createTranscriptStore()
    const ids: string[] = []
    // Each segment fits alone, but JSON-escaped newlines prevent both from fitting on the same page.
    const body = '\n'.repeat(13_000)
    for (const revision of ['old', 'new']) {
      const input = {
        ...metadata,
        segments: [cue(body), cue(revision + body, 1)],
      }
      const result = createFirstTranscriptPage(input, store)
      if (!result.ok || result.data.nextCursor === null) {
        throw new Error('Expected the first page and a continuation cursor.')
      }
      expect(result.data.segments).toStrictEqual([input.segments[0]])
      const payload = decodeTranscriptCursor(result.data.nextCursor)
      if (payload === null) {
        throw new Error('Expected a valid cursor with a version 4 UUID.')
      }
      expect(payload.position).toStrictEqual({ segmentIndex: 1, textOffset: 0 })
      expect(store.peek(payload.transcriptId)).toStrictEqual(input)
      ids.push(payload.transcriptId)
    }
    expect(new Set(ids).size).toBe(2)
    const firstId = ids[0]
    if (firstId === undefined) {
      throw new Error('Expected a first retrieval ID.')
    }
    expect(store.peek(firstId)?.segments[1]?.text).toBe('old' + body)
  })

  it(caseTitle(cases.deadlineAtEntry), () => {
    const build = vi.spyOn(pageBuilder, 'buildTranscriptPage')
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save')
    const input = { ...metadata, segments: [] }
    const reason = new Error('Deadline reached.')
    /**
     * Interrupts first-page processing during a deadline check.
     *
     * @returns Never returns normally.
     * @throws Throws the fixture's interruption reason.
     */
    const checkDeadline = () => {
      throw reason
    }

    throws(
      () => createFirstTranscriptPage(input, store, checkDeadline),
      (cause: unknown) => cause === reason,
    )
    expect(build).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.sharedDeadline), () => {
    const build = vi.spyOn(pageBuilder, 'buildTranscriptPage')
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save')
    const input = { ...metadata, segments: [cue('字幕')] }
    const checkDeadline = vi.fn(() => {})

    const result = createFirstTranscriptPage(input, store, checkDeadline)

    expect(result).toStrictEqual({ ok: true, data: { ...input, nextCursor: null } })
    expect(build).toHaveBeenCalledExactlyOnceWith(
      input,
      expect.any(String),
      undefined,
      checkDeadline,
    )
    expect(save).toHaveBeenCalledExactlyOnceWith(build.mock.calls[0]?.[1], input, checkDeadline)
  })

  it(caseTitle(cases.deadlineDuringPage), () => {
    const controller = new AbortController()
    const reason = new Error('Page construction interrupted.')
    const input = {
      ...metadata,
      segments: [cue('字幕')],
      /**
       * Triggers cancellation as the transcript language is read.
       *
       * @returns The fixture language after cancellation.
       */
      get language() {
        controller.abort(reason)
        return 'ja'
      },
    }
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save')

    throws(
      () => createFirstTranscriptPage(input, store, () => controller.signal.throwIfAborted()),
      (cause: unknown) => cause === reason,
    )
    expect(save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.deadlineDuringSave), () => {
    const controller = new AbortController()
    const reason = new Error('Save interrupted.')
    const now = vi
      .fn(() => 0)
      .mockImplementationOnce(() => {
        controller.abort(reason)
        return 0
      })
    const store = createTranscriptStore(now)
    const save = vi.spyOn(store, 'save')
    const input = { ...metadata, segments: [cue('字幕')] }

    throws(
      () => createFirstTranscriptPage(input, store, () => controller.signal.throwIfAborted()),
      (cause: unknown) => cause === reason,
    )
    const id = save.mock.calls[0]?.[0]
    if (id === undefined) {
      throw new Error('Expected an attempted save.')
    }
    expect(store.peek(id)).toBeNull()
  })

  it(caseTitle(cases.pageFailure), () => {
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save')
    const input: TranscriptData = {
      ...metadata,
      segments: [
        {
          startSeconds: null,
          endSeconds: null,
          text: null,
          error: { message: 'x'.repeat(50_000) },
        },
      ],
    }

    const error = expectFailureResult(createFirstTranscriptPage(input, store))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_PAGE_TOO_LARGE')
    expect(error.code).toBe(3115)
    expect(error.params).toStrictEqual({ limitCharacters: 50_000 })
    expect(error.cause).toBeUndefined()
    expect(save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.storeRefusal), () => {
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save').mockReturnValue(false)
    const input = { ...metadata, segments: [cue('字幕')] }

    const error = expectFailureResult(createFirstTranscriptPage(input, store))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_STORE_LIMIT_EXCEEDED')
    expect(error.code).toBe(3116)
    expect(error.params).toStrictEqual({ limitBytes: 64 * 1024 * 1024 })
    expect(error.cause).toBeUndefined()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.storeException), () => {
    const store = createTranscriptStore()
    const error = new Error('Unexpected store failure.')
    vi.spyOn(store, 'save').mockImplementation(() => {
      throw error
    })

    let thrown: unknown
    try {
      createFirstTranscriptPage({ ...metadata, segments: [] }, store)
    } catch (cause) {
      thrown = cause
    }
    expect(thrown).toBe(error)
  })
})
