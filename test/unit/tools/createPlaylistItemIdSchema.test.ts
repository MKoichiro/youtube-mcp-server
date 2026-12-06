import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { createPlaylistItemIdSchema } from '#src/tools/createPlaylistItemIdSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createPlaylistItemIdSchemaSuite } from '#test/cases/unit/tools/createPlaylistItemIdSchema'

const cases = createPlaylistItemIdSchemaSuite.cases
const schema = createPlaylistItemIdSchema('Provide one playlist item ID, without commas.')
const validatePublicId = new AjvJsonSchemaValidator().getValidator(
  schema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)

describe('createPlaylistItemIdSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      shortest: 'B',
      opaque: 'A +/雪\nZ',
      long: 'a'.repeat(256),
    }),
  )('$name', ({ data }) => {
    expect(validatePublicId(data).valid).toBe(true)
    expect(schema.parse(data)).toBe(data)
  })

  it.each(
    caseRows(cases.malformed, {
      empty: { id: '', message: 'The playlist item ID must not be empty.' },
      leading: {
        id: '\u3000item-B',
        message: 'The playlist item ID must not start with whitespace.',
      },
      trailing: { id: 'item-B\n', message: 'The playlist item ID must not end with whitespace.' },
    }),
  )('$name', ({ data: { id, message } }) => {
    expect(validatePublicId(id).valid).toBe(false)
    expect(schema.safeParse(id).error?.issues).toMatchObject([{ path: [], message }])
  })

  it(caseTitle(cases.nonString), () => {
    const id = ['item-B']
    expect(validatePublicId(id).valid).toBe(false)
    expect(schema.safeParse(id).error?.issues).toMatchObject([{ code: 'invalid_type', path: [] }])
  })

  it.each(
    caseRows(cases.comma, {
      move: 'Provide one playlist item ID, without commas.',
      removal: 'Pass each playlist item ID in a separate array element, without commas.',
    }),
  )('$name', ({ data: message }) => {
    const id = 'item-B,item-C'
    expect(validatePublicId(id).valid).toBe(false)
    expect(createPlaylistItemIdSchema(message).safeParse(id).error?.issues).toMatchObject([
      { path: [], message },
    ])
  })
})
