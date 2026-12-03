import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { deletePlaylistInputSchema } from '#src/tools/deletePlaylist/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { deletePlaylistInputSchemaSuite } from '#test/cases/unit/tools/deletePlaylist/schema/inputSchema'

const cases = deletePlaylistInputSchemaSuite.cases
const playlist = 'PL_study-1'
const publicSchema = deletePlaylistInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)

describe('deletePlaylistInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      id: playlist,
      url: `https://www.youtube.com/playlist?list=${playlist}`,
      foreignUrl: `https://example.org/playlist?list=${playlist}`,
      empty: '',
      padded: ` ${playlist} `,
    }),
  )('$name', ({ data }) => {
    const input = { playlist: data }
    expect(validatePublicInput(input).valid).toBe(true)
    expect(deletePlaylistInputSchema.parse(input)).toStrictEqual(input)
  })

  it.each(
    caseRows(cases.rejected, {
      bareString: playlist,
      missing: {},
      nullReference: { playlist: null },
      numericReference: { playlist: 42 },
      arrayReference: { playlist: [playlist] },
      confirmation: { playlist, confirmationToken: 'confirm' },
      edit: { playlist, title: 'Study' },
      entries: { playlist, playlistItemIds: ['entry-1'] },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(deletePlaylistInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.publicSchema), () => {
    expect(publicSchema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['playlist'],
      properties: { playlist: { type: 'string' } },
    })
    expect(Object.keys(publicSchema.properties ?? {})).toEqual(['playlist'])
  })
})
