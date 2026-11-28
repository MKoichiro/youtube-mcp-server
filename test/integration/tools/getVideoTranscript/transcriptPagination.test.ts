import { assert, describe, expect, it } from 'vitest'

import { AppError } from '#src/errors/index'
import { createFirstTranscriptPage } from '#src/tools/getVideoTranscript/createFirstTranscriptPage'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { readNextTranscriptPage } from '#src/tools/getVideoTranscript/readNextTranscriptPage'
import type { TranscriptPage } from '#src/tools/getVideoTranscript/transcriptPage'
import type { TranscriptPageResult } from '#src/tools/getVideoTranscript/transcriptPageResult'
import { caseTitle } from '#test/cases/helpers'
import { transcriptPaginationSuite } from '#test/cases/integration/tools/getVideoTranscript/transcriptPagination'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = transcriptPaginationSuite.cases
const metadata = { videoId: 'dQw4w9WgXcQ', language: null, subtitleType: 'automatic' } as const
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/**
 * Require a successful transcript page before checking its contents.
 *
 * @param result - Pagination result under test.
 * @returns The successful transcript page.
 * @throws If the operation returned a failure.
 */
const expectPage = (result: TranscriptPageResult): TranscriptPage => {
  assert(result.ok, 'Expected a readable transcript page')
  return result.data
}

describe('transcript pagination', () => {
  it(caseTitle(cases.traversal), () => {
    const edge = { startSeconds: 0, endSeconds: 1, text: '繰り返し' }
    // A JSON-encoded NUL occupies six characters. Mix NULs and combining marks to force a text split.
    const longCue = {
      startSeconds: 1,
      endSeconds: null,
      text: 'か\u3099\0'.repeat(8_000),
      error: { message: 'Missing end time.' },
    }
    const source = { ...metadata, segments: [edge, longCue, edge] }
    const store = createTranscriptStore()
    const pages = [expectPage(createFirstTranscriptPage(source, store))]
    let cursor = pages[0]?.nextCursor
    assert(typeof cursor === 'string')
    const seen = new Set<string>()
    while (cursor !== null) {
      // Bound the number of requests to catch both repeated cursors and an endless sequence of new cursors.
      expect(seen.has(cursor)).toBe(false)
      expect(seen.size).toBeLessThan(5)
      seen.add(cursor)
      const page = expectPage(readNextTranscriptPage(cursor, store))
      pages.push(page)
      cursor = page.nextCursor
    }

    for (const page of pages) {
      expect(page).toMatchObject(metadata)
      const size = Array.from(segmenter.segment(JSON.stringify(page)), ({ index }) => index).length
      expect(size).toBeLessThanOrEqual(50_000)
    }
    expect(pages.at(-1)?.nextCursor).toBeNull()
    const segments = pages.flatMap((page) => page.segments)
    expect(segments[0]).toStrictEqual(edge)
    expect(segments.at(-1)).toStrictEqual(edge)
    const fragments = segments.slice(1, -1)
    expect(fragments.length).toBeGreaterThan(1)
    const boundaries = segmenter.segment(longCue.text)
    let joined = ''
    for (const fragment of fragments) {
      assert(fragment.partial === true && fragment.text.length > 0)
      expect(fragment).toStrictEqual({ ...longCue, partial: true, text: fragment.text })
      expect(boundaries.containing(joined.length)?.index).toBe(joined.length)
      joined += fragment.text
    }
    expect(joined).toBe(longCue.text)
  })

  it(caseTitle(cases.replay), () => {
    let now = 0
    const store = createTranscriptStore(() => now)
    const head = { startSeconds: 0, endSeconds: 1, text: '\0'.repeat(5_000) }
    const tail = { startSeconds: 1, endSeconds: 2, text: '\0'.repeat(5_000) }
    const first = expectPage(
      createFirstTranscriptPage({ ...metadata, segments: [head, tail] }, store),
    )
    const cursor = first.nextCursor
    assert(typeof cursor === 'string')
    expect(first.segments).toStrictEqual([head])
    expectPage(
      createFirstTranscriptPage({ ...metadata, segments: [{ ...tail, text: '更新' }] }, store),
    )

    now = 1_799_999
    const expected = { ...metadata, segments: [tail], nextCursor: null }
    expect(expectPage(readNextTranscriptPage(cursor, store))).toStrictEqual(expected)
    now += 1
    expect(expectPage(readNextTranscriptPage(cursor, store))).toStrictEqual(expected)
    now += 1_800_000
    const error = expectFailureResult(readNextTranscriptPage(cursor, store))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_RESULT_UNAVAILABLE')
    expect(error.code).toBe(3117)
    expect(error.params).toStrictEqual({})
    expect(error.cause).toBeUndefined()
  })
})
