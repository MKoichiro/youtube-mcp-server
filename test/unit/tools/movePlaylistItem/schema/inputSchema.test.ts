import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type MovePlaylistItemInput,
  movePlaylistItemInputSchema,
} from '#src/tools/movePlaylistItem/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { movePlaylistItemInputSchemaSuite } from '#test/cases/unit/tools/movePlaylistItem/schema/inputSchema'

const cases = movePlaylistItemInputSchemaSuite.cases
const publicSchema = movePlaylistItemInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const playlist = 'PLstudy'
const playlistItemId = 'item-B'
const playlistPosition = 2
const input = { playlist, playlistItemId, playlistPosition }

describe('movePlaylistItemInputSchema', () => {
  it(caseTitle(cases.publicShape), () => {
    expect(publicSchema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        playlist: { type: 'string' },
        playlistItemId: { type: 'string' },
        playlistPosition: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
      },
    })
    expect(publicSchema.required).toHaveLength(3)
    expect(publicSchema.required).toEqual(expect.arrayContaining(Object.keys(input)))
    expect(new Set(Object.keys(publicSchema.properties ?? {}))).toEqual(new Set(Object.keys(input)))
  })

  it.each(
    caseRows(cases.accepted, {
      first: { ...input, playlistPosition: 1 },
      playlistUrl: { ...input, playlist: 'https://www.youtube.com/playlist?list=PLstudy' },
      emptyPlaylist: { ...input, playlist: '' },
      paddedPlaylist: { ...input, playlist: ' PLstudy ' },
      opaqueId: { ...input, playlistItemId: 'A +/雪\nZ' },
      safeMaximum: { ...input, playlistPosition: Number.MAX_SAFE_INTEGER },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(movePlaylistItemInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalid, {
      missingPlaylist: { playlistItemId, playlistPosition },
      missingId: { playlist, playlistPosition },
      missingPosition: { playlist, playlistItemId },
      extra: { ...input, videoId: '01234567890' },
      nullInput: null,
      nullPlaylist: { ...input, playlist: null },
      arrayId: { ...input, playlistItemId: [playlistItemId] },
      zero: { ...input, playlistPosition: 0 },
      negative: { ...input, playlistPosition: -1 },
      fraction: { ...input, playlistPosition: 1.5 },
      numericString: { ...input, playlistPosition: '2' },
      nullPosition: { ...input, playlistPosition: null },
      unsafe: { ...input, playlistPosition: Number.MAX_SAFE_INTEGER + 1 },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(movePlaylistItemInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.comma), () => {
    const joined = { ...input, playlistItemId: 'item-A,item-B' }
    expect(validatePublicInput(joined).valid).toBe(false)
    const result = movePlaylistItemInputSchema.safeParse(joined)
    expect(result.error?.issues).toMatchObject([
      { path: ['playlistItemId'], message: 'Provide one playlist item ID, without commas.' },
    ])
  })

  it(caseTitle(cases.parsedType), () => {
    expectTypeOf<MovePlaylistItemInput>().toEqualTypeOf<{
      playlist: string
      playlistItemId: string
      playlistPosition: number
    }>()
  })
})
