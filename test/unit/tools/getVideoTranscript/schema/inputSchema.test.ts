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
      onlyPreferences: { languages: ['en'] },
      withKind: { cursor: 'next', subtitleType: 'manual' },
      withLanguages: { cursor: 'next', languages: ['ja'] },
    }),
  )('$name', ({ data }) => {
    const result = getVideoTranscriptInputSchema.safeParse(data)
    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([
      {
        path: [],
        message: 'Pass video with optional languages and subtitleType, or pass cursor alone.',
      },
    ])
  })

  it.each(
    caseRows(cases.rejected, {
      emptyList: { video: 'v', languages: [] },
      invalidLanguage: { video: 'v', languages: ['ja', 'und'] },
      invalidKind: { video: 'v', subtitleType: 'translated' },
      undefinedKind: { video: 'v', subtitleType: undefined },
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

  it(caseTitle(cases.preferences), () => {
    const video = YTF.VIDEO_ID.DEFAULT
    const subtitleType = 'manual'
    expect(
      getVideoTranscriptInputSchema.parse({
        video,
        subtitleType,
        languages: ['EN-gb', 'en-GB', 'en'],
      }),
    ).toStrictEqual({ video, subtitleType, languages: ['en-GB', 'en'] })
  })

  it(caseTitle(cases.publicSchema), () => {
    const schema = getVideoTranscriptInputSchema.toJSONSchema({ io: 'input' })
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      if: { required: ['cursor'] },
      then: { maxProperties: 1 },
      else: { required: ['video'] },
      properties: {
        languages: { type: 'array', minItems: 1, items: { type: 'string' } },
        subtitleType: { enum: ['manual', 'automatic'] },
        video: { type: 'string', description: expect.stringContaining('YouTube') as unknown },
        cursor: { type: 'string', description: expect.stringContaining('nextCursor') as unknown },
      },
    })
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual([
      'cursor',
      'languages',
      'subtitleType',
      'video',
    ])
    expect(schema.maxProperties).toBeUndefined()
    expect(schema.required ?? []).toEqual([])
  })

  // Verify this static contract during project type checking as well as exercising the code with Vitest.
  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof getVideoTranscriptInputSchema.parse>
    type Invalid =
      | Record<string, never>
      | { video: string; cursor: string }
      | { cursor: string; languages: string[] }
      | { cursor: string; subtitleType: 'automatic' }
      | { video: string; cursor: undefined }
      | { video: undefined; cursor: string }

    expectTypeOf<{ video: string } | { cursor: string }>().toExtend<Parsed>()
    expectTypeOf<Parsed>().toExtend<GetVideoTranscriptInput>()
    expectTypeOf<GetVideoTranscriptInput>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
