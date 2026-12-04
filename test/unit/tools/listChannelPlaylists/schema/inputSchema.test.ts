import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type ListChannelPlaylistsInput,
  listChannelPlaylistsInputSchema,
} from '#src/tools/listChannelPlaylists/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listChannelPlaylistsInputSchemaSuite } from '#test/cases/unit/tools/listChannelPlaylists/schema/inputSchema'

const cases = listChannelPlaylistsInputSchemaSuite.cases
const publicSchema = listChannelPlaylistsInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const channel = 'UCabcdefghijklmnopqrstuv'

describe('listChannelPlaylistsInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      id: { channel },
      handle: { channel: '@YouTubeCreators' },
      url: { channel: 'https://www.youtube.com/@YouTubeCreators/videos' },
      emptyChannel: { channel: '' },
      displayName: { channel: 'YouTube Creators' },
      minimum: { channel, pageSize: 1 },
      maximum: { channel, pageSize: 50 },
      cursor: { cursor: 'channel-playlists-page-2' },
      whitespaceCursor: { cursor: '  ' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(listChannelPlaylistsInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      empty: {},
      onlySize: { pageSize: 1 },
      mixed: { channel, cursor: 'next' },
      cursorWithSize: { cursor: 'next', pageSize: 1 },
      all: { channel, cursor: 'next', pageSize: 1 },
      zero: { channel, pageSize: 0 },
      overLimit: { channel, pageSize: 51 },
      fraction: { channel, pageSize: 1.5 },
      stringSize: { channel, pageSize: '1' },
      nullSize: { channel, pageSize: null },
      nullChannel: { channel: null },
      numberChannel: { channel: 7 },
      emptyCursor: { cursor: '' },
      nullCursor: { cursor: null },
      numberCursor: { cursor: 7 },
      unknown: { channel, other: true },
      unknownContinuation: { cursor: 'next', other: true },
      nullInput: null,
      arrayInput: [],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(listChannelPlaylistsInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.explicitUndefined, {
      pageSize: { channel, pageSize: undefined },
      cursor: { channel, cursor: undefined },
      channel: { cursor: 'next', channel: undefined },
      continuationSize: { cursor: 'next', pageSize: undefined },
    }),
  )('$name', ({ data }) => {
    expect(listChannelPlaylistsInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.publicFields), () => {
    expect(publicSchema).toMatchObject({
      properties: {
        cursor: { minLength: 1 },
        pageSize: { minimum: 1, maximum: 50 },
      },
    })
    expect(publicSchema).toHaveProperty(
      'properties.cursor.description',
      expect.stringContaining('nextCursor'),
    )
    expect(publicSchema).toHaveProperty(
      'properties.pageSize.description',
      expect.stringContaining('50'),
    )
    expect(publicSchema).not.toHaveProperty('properties.pageSize.default')
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof listChannelPlaylistsInputSchema.parse>
    type Invalid =
      | { pageSize: number }
      | { channel: string; cursor: string }
      | { cursor: string; pageSize: number }
      | { channel: string; pageSize: undefined }
      | { channel: string; cursor: undefined }
      | { cursor: string; channel: undefined }
      | { cursor: string; pageSize: undefined }

    expectTypeOf<Parsed>().toExtend<ListChannelPlaylistsInput>()
    expectTypeOf<ListChannelPlaylistsInput>().toExtend<Parsed>()
    expectTypeOf<{ channel: string; pageSize?: number } | { cursor: string }>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
