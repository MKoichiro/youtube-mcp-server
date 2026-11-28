import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type GetVideoTranscriptInput,
  getVideoTranscriptInputSchema,
} from '#src/tools/getVideoTranscript/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { getVideoTranscriptInputSchemaSuite } from '#test/cases/unit/tools/getVideoTranscript/schema/inputSchema'
import { YTF } from '#test/fixtures/youtube'

const cases = getVideoTranscriptInputSchemaSuite.cases

describe('getVideoTranscriptInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      videoId: { video: YTF.VIDEO_ID.DEFAULT },
      videoUrl: { video: `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}?t=30` },
      cursor: { cursor: 'opaque-cursor' },
      emptyVideo: { video: '' },
      emptyCursor: { cursor: '' },
    }),
  )('$name', ({ data }) => {
    expect(getVideoTranscriptInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.exclusive, {
      both: { video: YTF.VIDEO_ID.DEFAULT, cursor: 'next' },
      neither: {},
    }),
  )('$name', ({ data }) => {
    const result = getVideoTranscriptInputSchema.safeParse(data)
    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([
      { path: [], message: 'Provide exactly one of video or cursor.' },
    ])
  })

  it.each(
    caseRows(cases.rejected, {
      videoNumber: { video: 42 },
      cursorNull: { cursor: null },
      videoUndefined: { video: undefined },
      cursorUndefined: { cursor: undefined },
      unknownKey: { video: YTF.VIDEO_ID.DEFAULT, language: 'ja' },
      array: [{ video: YTF.VIDEO_ID.DEFAULT }],
    }),
  )('$name', ({ data }) => {
    expect(getVideoTranscriptInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.publicSchema), () => {
    const schema = getVideoTranscriptInputSchema.toJSONSchema({ io: 'input' })
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      minProperties: 1,
      maxProperties: 1,
      properties: {
        video: { type: 'string', description: expect.stringContaining('YouTube') as unknown },
        cursor: { type: 'string', description: expect.stringContaining('nextCursor') as unknown },
      },
    })
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual(['cursor', 'video'])
    expect(schema.required ?? []).toEqual([])
  })

  // Verify this static contract during project type checking as well as exercising the code with Vitest.
  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof getVideoTranscriptInputSchema.parse>
    type Invalid =
      | Record<string, never>
      | { video: string; cursor: string }
      | { video: string; cursor: undefined }
      | { video: undefined; cursor: string }

    expectTypeOf<{ video: string } | { cursor: string }>().toExtend<Parsed>()
    expectTypeOf<Parsed>().toExtend<GetVideoTranscriptInput>()
    expectTypeOf<GetVideoTranscriptInput>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
