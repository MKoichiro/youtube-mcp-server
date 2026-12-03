import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type RemoveVideosFromPlaylistInput,
  removeVideosFromPlaylistInputSchema,
} from '#src/tools/removeVideosFromPlaylist/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { removeVideosFromPlaylistInputSchemaSuite } from '#test/cases/unit/tools/removeVideosFromPlaylist/schema/inputSchema'

const cases = removeVideosFromPlaylistInputSchemaSuite.cases
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(
  removeVideosFromPlaylistInputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)
const playlist = 'PLstudy'
const item = 'item.C_12-xy'

describe('removeVideosFromPlaylistInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      one: { playlist, playlistItemIds: [item] },
      playlistUrl: {
        playlist: 'https://www.youtube.com/playlist?list=PLstudy',
        playlistItemIds: [item],
      },
      emptyPlaylist: { playlist: '', playlistItemIds: [item] },
      originalPlaylist: { playlist: ' PLstudy ', playlistItemIds: [item] },
      repeated: { playlist, playlistItemIds: [item, 'item-B', item] },
      opaque: { playlist, playlistItemIds: ['A +/雪\nZ', 'x'.repeat(256)] },
      beyondBatch: {
        playlist,
        playlistItemIds: Array.from({ length: 51 }, (_, index) => String(index)),
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(removeVideosFromPlaylistInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidShape, {
      missingPlaylist: { playlistItemIds: [item] },
      missingIds: { playlist },
      nullPlaylist: { playlist: null, playlistItemIds: [item] },
      nullIds: { playlist, playlistItemIds: null },
      singleId: { playlist, playlistItemIds: item },
      emptyList: { playlist, playlistItemIds: [] },
      unknownKey: { playlist, playlistItemIds: [item], extra: true },
      nullInput: null,
      arrayInput: [playlist, item],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(removeVideosFromPlaylistInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidEntry, {
      empty: { value: '', reason: /empty/i },
      leadingSpace: { value: ' item-B', reason: /start with whitespace/i },
      trailingNewline: { value: 'item-B\n', reason: /end with whitespace/i },
      unicodeSpace: { value: '\u3000item-B', reason: /start with whitespace/i },
      comma: { value: 'item-B,item-C', reason: /separate array element.*commas/i },
      number: { value: 123, reason: /string/i },
      null: { value: null, reason: /string/i },
    }),
  )('$name', ({ data }) => {
    const input = { playlist, playlistItemIds: [item, data.value] }
    expect(validatePublicInput(input).valid).toBe(false)
    const result = removeVideosFromPlaylistInputSchema.safeParse(input)
    expect(result.success).toBe(false)
    const issues = result.error?.issues
    expect(issues?.map((issue) => issue.path)).toStrictEqual([['playlistItemIds', 1]])
    expect(issues?.[0]?.message).toMatch(data.reason)
  })

  it(caseTitle(cases.parsedType), () => {
    expectTypeOf<RemoveVideosFromPlaylistInput>().toEqualTypeOf<{
      playlist: string
      playlistItemIds: string[]
    }>()
  })
})
