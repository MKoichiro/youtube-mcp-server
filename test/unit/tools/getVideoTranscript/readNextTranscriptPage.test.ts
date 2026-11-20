import { describe, expect, it, vi } from 'vitest'

import {
  createTranscriptStore,
  TRANSCRIPT_STORE_TTL_MS,
  type TranscriptStore,
} from '#src/tools/getVideoTranscript/createTranscriptStore'
import { readNextTranscriptPage } from '#src/tools/getVideoTranscript/readNextTranscriptPage'
import { encodeTranscriptCursor } from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import type { TranscriptData } from '#src/tools/getVideoTranscript/transcriptData'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readNextTranscriptPageSuite } from '#test/cases/unit/tools/getVideoTranscript/readNextTranscriptPage'

const cases = readNextTranscriptPageSuite.cases
const transcriptId = 'dc48acd6-925c-4f2b-841c-53c4a159ba82'
const metadata = { videoId: 'dQw4w9WgXcQ', language: 'ja', subtitleType: 'manual' } as const
const cursor = (segmentIndex = 0, textOffset = 0): string =>
  encodeTranscriptCursor({ version: 1, transcriptId, position: { segmentIndex, textOffset } })

const transcript = (text: string | null): TranscriptData => ({
  ...metadata,
  segments: [
    text === null
      ? { startSeconds: null, endSeconds: 1, text, error: { message: 'Missing text.' } }
      : { startSeconds: 0, endSeconds: 1, text },
  ],
})

const observeStore = (data: TranscriptData | null) => {
  const operations: [string, string][] = []
  const store: TranscriptStore = {
    save: () => {
      throw new Error('Unexpected save during a continued read.')
    },
    peek: (id) => {
      operations.push(['peek', id])
      return data
    },
    touch: (id) => {
      operations.push(['touch', id])
      return true
    },
  }
  return { store, operations }
}

describe('readNextTranscriptPage', () => {
  it(caseTitle(cases.malformed), () => {
    const { store, operations } = observeStore(transcript('abc'))

    expect(readNextTranscriptPage('invalid!', store)).toStrictEqual({
      ok: false,
      error: 'invalid-cursor',
    })
    expect(operations).toStrictEqual([])
  })

  it(caseTitle(cases.missing), () => {
    const { store, operations } = observeStore(null)

    expect(readNextTranscriptPage(cursor(), store)).toStrictEqual({
      ok: false,
      error: 'transcript-unavailable',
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
    expect(readNextTranscriptPage(cursor(index, offset), store)).toStrictEqual({
      ok: false,
      error: 'invalid-cursor',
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
    expect(readNextTranscriptPage(cursor(), store)).toStrictEqual({
      ok: false,
      error: 'page-too-large',
    })
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })

  it(caseTitle(cases.expiryDuringRead), () => {
    const now = vi.fn(() => 0)
    const store = createTranscriptStore(now)
    store.save(transcriptId, transcript('abc'))
    now.mockReturnValueOnce(TRANSCRIPT_STORE_TTL_MS - 1).mockReturnValue(TRANSCRIPT_STORE_TTL_MS)

    expect(readNextTranscriptPage(cursor(), store)).toStrictEqual({
      ok: false,
      error: 'transcript-unavailable',
    })
    expect(store.peek(transcriptId)).toBeNull()
  })

  it(caseTitle(cases.unexpected), () => {
    const { store, operations } = observeStore(transcript('abc'))
    const error = new Error('Unexpected update failure.')
    const failingStore = {
      ...store,
      touch: () => {
        throw error
      },
    }

    expect(() => readNextTranscriptPage(cursor(), failingStore)).toThrow(error)
    expect(operations).toStrictEqual([['peek', transcriptId]])
  })
})
