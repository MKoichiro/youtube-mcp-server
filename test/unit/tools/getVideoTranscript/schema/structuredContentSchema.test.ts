import { describe, expect, it } from 'vitest'

import { getVideoTranscriptOutputSchema } from '#src/tools/getVideoTranscript/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { getVideoTranscriptOutputSchemaSuite } from '#test/cases/unit/tools/getVideoTranscript/schema/structuredContentSchema'
import { YTF } from '#test/fixtures/youtube'

const cases = getVideoTranscriptOutputSchemaSuite.cases
const whole = { startSeconds: 0, endSeconds: 2.5, text: 'Hello' }
const error = { message: 'Could not parse the start time.' }
const damaged = { ...whole, startSeconds: null, error }
const page = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  language: 'en',
  subtitleType: 'manual',
  segments: [whole],
  nextCursor: 'next',
}

describe('getVideoTranscriptOutputSchema', () => {
  it(caseTitle(cases.noMatch), () => {
    const body = {
      videoId: page.videoId,
      error: { code: 3119, message: 'No match.' },
      subtitles: [
        { language: 'en', subtitleType: 'manual', status: 'candidate', unavailableReason: null },
      ],
    }
    expect(getVideoTranscriptOutputSchema.parse(body)).toStrictEqual(body)
    expect(getVideoTranscriptOutputSchema.safeParse({ ...page, ...body }).success).toBe(false)
    expect(getVideoTranscriptOutputSchema.safeParse({ ...body, subtitles: [] }).success).toBe(false)
    expect(
      getVideoTranscriptOutputSchema.safeParse({ ...body, error: { ...body.error, code: 3120 } })
        .success,
    ).toBe(false)
  })

  it.each(
    caseRows(cases.validPage, {
      emptyFinal: {
        ...page,
        language: null,
        subtitleType: 'automatic',
        segments: [],
        nextCursor: null,
      },
      mixed: {
        ...page,
        segments: [whole, damaged, { ...whole, partial: true }, { ...damaged, partial: true }],
      },
      timingError: {
        ...page,
        segments: [{ ...whole, startSeconds: 4, error: { message: 'End precedes start.' } }],
      },
      unreadableText: {
        ...page,
        segments: [{ startSeconds: null, endSeconds: null, text: null, error }],
      },
    }),
  )('$name', ({ data }) => {
    expect(getVideoTranscriptOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.missingField, {
      videoId: 'videoId',
      language: 'language',
      subtitleType: 'subtitleType',
      segments: 'segments',
      nextCursor: 'nextCursor',
    } as const),
  )('$name', ({ data: key }) => {
    const incomplete: Partial<typeof page> = { ...page }
    delete incomplete[key]
    expect(getVideoTranscriptOutputSchema.safeParse(incomplete).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidPage, {
      videoId: { videoId: 42 },
      language: { language: 42 },
      subtitleType: { subtitleType: 'translated' },
      segments: { segments: null },
      nextCursor: { nextCursor: 0 },
      unknownField: { extra: true },
    }),
  )('$name', ({ data }) => {
    expect(getVideoTranscriptOutputSchema.safeParse({ ...page, ...data }).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidSegment, {
      negativeStart: { ...whole, startSeconds: -1 },
      negativeEnd: { ...damaged, endSeconds: -1 },
      missingStart: { endSeconds: 1, text: '' },
      missingEnd: { startSeconds: 0, text: '' },
      missingText: { startSeconds: 0, endSeconds: 1, error },
      nullTime: { ...whole, endSeconds: null },
      nullText: { ...whole, text: null },
      nullFragment: { ...damaged, text: null, partial: true },
      falsePartial: { ...whole, partial: false },
      undefinedPartial: { ...whole, partial: undefined },
      nullError: { ...whole, error: null },
      missingMessage: { ...damaged, error: {} },
      extraErrorField: { ...damaged, error: { ...error, extra: true } },
      extraSegmentField: { ...whole, extra: true },
    }),
  )('$name', ({ data: segment }) => {
    expect(getVideoTranscriptOutputSchema.safeParse({ ...page, segments: [segment] }).success).toBe(
      false,
    )
  })
})
