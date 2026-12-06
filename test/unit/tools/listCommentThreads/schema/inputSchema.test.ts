import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type ListCommentThreadsInput,
  listCommentThreadsInputSchema,
} from '#src/tools/listCommentThreads/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listCommentThreadsInputSchemaSuite } from '#test/cases/unit/tools/listCommentThreads/schema/inputSchema'

const cases = listCommentThreadsInputSchemaSuite.cases
const publicSchema = listCommentThreadsInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const video = '01234567890'
const channel = '@YouTubeCreators'
const cursor = 'previous-page'

describe('listCommentThreadsInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      video: { video },
      videoRelevance: { video: 'https://youtu.be/01234567890', order: 'relevance', pageSize: 1 },
      videoTime: { video, order: 'time' },
      channel: { channel },
      channelTime: { channel, order: 'time', pageSize: 100 },
      emptyReference: { video: '' },
      cursor: { cursor },
      whitespaceCursor: { cursor: '  ' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(listCommentThreadsInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      empty: {},
      onlyOptions: { order: 'time', pageSize: 20 },
      bothTargets: { video, channel },
      cursorVideo: { cursor, video },
      cursorChannel: { cursor, channel },
      cursorOrder: { cursor, order: 'time' },
      cursorSize: { cursor, pageSize: 20 },
      channelRelevance: { channel, order: 'relevance' },
      unknownOrder: { video, order: 'popular' },
      zero: { video, pageSize: 0 },
      overLimit: { channel, pageSize: 101 },
      fraction: { video, pageSize: 1.5 },
      stringSize: { channel, pageSize: '20' },
      nullVideo: { video: null },
      numberChannel: { channel: 7 },
      emptyCursor: { cursor: '' },
      numberCursor: { cursor: 7 },
      unknownFirstPage: { video, other: true },
      unknownContinuation: { cursor, other: true },
      nullInput: null,
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(listCommentThreadsInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.explicitUndefined, {
      video: { channel, video: undefined },
      channel: { video, channel: undefined },
      order: { video, order: undefined },
      pageSize: { channel, pageSize: undefined },
      cursor: { video, cursor: undefined },
      continuationOrder: { cursor, order: undefined },
    }),
  )('$name', ({ data }) => {
    expect(listCommentThreadsInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.publicFields), () => {
    expect(publicSchema).toMatchObject({
      properties: {
        cursor: { minLength: 1 },
        pageSize: { minimum: 1, maximum: 100 },
      },
    })
    expect(publicSchema).toHaveProperty(
      'properties.cursor.description',
      expect.stringContaining('nextCursor'),
    )
    expect(publicSchema).toHaveProperty(
      'properties.order.description',
      expect.stringMatching(/defaults? to time/i),
    )
    expect(publicSchema).toHaveProperty(
      'properties.pageSize.description',
      expect.stringContaining('20'),
    )
    expect(publicSchema).not.toHaveProperty('properties.order.default')
    expect(publicSchema).not.toHaveProperty('properties.pageSize.default')
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof listCommentThreadsInputSchema.parse>
    type Valid =
      | { video: string; order?: 'time' | 'relevance'; pageSize?: number }
      | { channel: string; order?: 'time'; pageSize?: number }
      | { cursor: string }
    type Invalid =
      | { pageSize: number }
      | { channel: string; video: string }
      | { channel: string; order: 'relevance' }
      | { video: string; order: 'popular' }
      | { cursor: string; channel: string }
      | { cursor: string; video: string }
      | { cursor: string; order: 'time' }
      | { cursor: string; pageSize: number }
      | { video: string; pageSize: undefined }
      | { video: string; channel: undefined }
      | { channel: string; order: undefined }
      | { channel: string; cursor: undefined }
      | { cursor: string; video: undefined }

    expectTypeOf<Parsed>().toExtend<ListCommentThreadsInput>()
    expectTypeOf<ListCommentThreadsInput>().toExtend<Parsed>()
    expectTypeOf<Valid>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
