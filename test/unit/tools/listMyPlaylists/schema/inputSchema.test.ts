import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type ListMyPlaylistsInput,
  listMyPlaylistsInputSchema,
} from '#src/tools/listMyPlaylists/schema/inputSchema'
import {
  type ChannelPlaylistPageInput,
  channelPlaylistPageInputSchema,
} from '#src/tools/playlistPagination/channelPlaylistPageInputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listMyPlaylistsInputSchemaSuite } from '#test/cases/unit/tools/listMyPlaylists/schema/inputSchema'

const cases = listMyPlaylistsInputSchemaSuite.cases
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(
  listMyPlaylistsInputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)

describe('listMyPlaylistsInputSchema', () => {
  it(caseTitle(cases.sharedSchema), () => {
    expect(listMyPlaylistsInputSchema).toBe(channelPlaylistPageInputSchema)
    expectTypeOf<ListMyPlaylistsInput>().toEqualTypeOf<ChannelPlaylistPageInput>()
  })

  it.each(
    caseRows(cases.accepted, {
      empty: {},
      minimum: { pageSize: 1 },
      maximum: { pageSize: 50 },
      cursor: { cursor: 'next' },
      emptyCursor: { cursor: '' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(listMyPlaylistsInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      zero: { pageSize: 0 },
      overLimit: { pageSize: 51 },
      negative: { pageSize: -1 },
      fraction: { pageSize: 1.5 },
      stringSize: { pageSize: '3' },
      nullSize: { pageSize: null },
      nullCursor: { cursor: null },
      cursorWithSize: { cursor: 'next', pageSize: 3 },
      unknown: { other: true },
      nullInput: null,
      arrayInput: [],
      playlist: { playlist: 'PL123' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(listMyPlaylistsInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.explicitUndefined, {
      pageSize: { pageSize: undefined },
      cursor: { cursor: undefined },
    }),
  )('$name', ({ data }) => {
    expect(listMyPlaylistsInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof listMyPlaylistsInputSchema.parse>
    type Invalid = { cursor: string; pageSize: number } | { cursor: string; pageSize: undefined }
    expectTypeOf<Parsed>().toExtend<ListMyPlaylistsInput>()
    expectTypeOf<ListMyPlaylistsInput>().toExtend<Parsed>()
    expectTypeOf<{ pageSize?: number } | { cursor: string }>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
