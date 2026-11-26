import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type ListPlaylistItemsInput,
  listPlaylistItemsInputSchema,
} from '#src/tools/listPlaylistItems/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listPlaylistItemsInputSchemaSuite } from '#test/cases/unit/tools/listPlaylistItems/schema/inputSchema'

const cases = listPlaylistItemsInputSchemaSuite.cases
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(
  listPlaylistItemsInputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)

describe('listPlaylistItemsInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      id: { playlist: 'PL123' },
      url: { playlist: 'https://www.youtube.com/playlist?list=PL123' },
      emptyPlaylist: { playlist: '' },
      minimum: { playlist: 'PL123', pageSize: 1 },
      maximum: { playlist: 'PL123', pageSize: 50 },
      cursor: { cursor: 'next' },
      emptyCursor: { cursor: '' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(listPlaylistItemsInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      zero: { playlist: 'PL123', pageSize: 0 },
      overLimit: { playlist: 'PL123', pageSize: 51 },
      negative: { playlist: 'PL123', pageSize: -1 },
      fraction: { playlist: 'PL123', pageSize: 1.5 },
      stringSize: { playlist: 'PL123', pageSize: '3' },
      nullSize: { playlist: 'PL123', pageSize: null },
      nullCursor: { cursor: null },
      cursorWithSize: { cursor: 'next', pageSize: 3 },
      unknown: { playlist: 'PL123', other: true },
      nullInput: null,
      arrayInput: [],
      empty: {},
      onlySize: { pageSize: 2 },
      nullPlaylist: { playlist: null },
      playlistWithCursor: { playlist: 'PL123', cursor: 'next' },
      all: { playlist: 'PL123', pageSize: 2, cursor: 'next' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(listPlaylistItemsInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.explicitUndefined, {
      pageSize: { playlist: 'PL123', pageSize: undefined },
      cursor: { playlist: 'PL123', cursor: undefined },
      playlist: { cursor: 'next', playlist: undefined },
    }),
  )('$name', ({ data }) => {
    expect(listPlaylistItemsInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof listPlaylistItemsInputSchema.parse>
    type Invalid =
      | { pageSize: number }
      | { playlist: string; cursor: string }
      | { cursor: string; pageSize: number }
      | { cursor: string; pageSize: undefined }
    expectTypeOf<Parsed>().toExtend<ListPlaylistItemsInput>()
    expectTypeOf<ListPlaylistItemsInput>().toExtend<Parsed>()
    expectTypeOf<{ playlist: string; pageSize?: number } | { cursor: string }>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
