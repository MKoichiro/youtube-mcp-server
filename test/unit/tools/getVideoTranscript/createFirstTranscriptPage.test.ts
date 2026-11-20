import { describe, expect, it, vi } from 'vitest'

import { createFirstTranscriptPage } from '#src/tools/getVideoTranscript/createFirstTranscriptPage'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { decodeTranscriptCursor } from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import type { TranscriptData } from '#src/tools/getVideoTranscript/transcriptData'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createFirstTranscriptPageSuite } from '#test/cases/unit/tools/getVideoTranscript/createFirstTranscriptPage'

const cases = createFirstTranscriptPageSuite.cases
const metadata = { videoId: 'dQw4w9WgXcQ', language: 'ja', subtitleType: 'manual' } as const
const cue = (text: string, startSeconds = 0) => ({
  startSeconds,
  endSeconds: startSeconds + 1,
  text,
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
    // 各区間は単独ならページに収まるが，改行の JSON エスケープを含めて 2 区間は収まらない．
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

    expect(createFirstTranscriptPage(input, store)).toStrictEqual({
      ok: false,
      error: 'page-too-large',
    })
    expect(save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.storeRefusal), () => {
    const store = createTranscriptStore()
    const save = vi.spyOn(store, 'save').mockReturnValue(false)
    const input = { ...metadata, segments: [cue('字幕')] }

    expect(createFirstTranscriptPage(input, store)).toStrictEqual({
      ok: false,
      error: 'transcript-too-large',
    })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.storeException), () => {
    const store = createTranscriptStore()
    const error = new Error('Unexpected store failure.')
    vi.spyOn(store, 'save').mockImplementation(() => {
      throw error
    })

    expect(() => createFirstTranscriptPage({ ...metadata, segments: [] }, store)).toThrow(error)
  })
})
