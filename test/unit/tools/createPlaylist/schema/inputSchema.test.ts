import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type CreatePlaylistInput,
  createPlaylistInputSchema,
} from '#src/tools/createPlaylist/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createPlaylistInputSchemaSuite } from '#test/cases/unit/tools/createPlaylist/schema/inputSchema'

const cases = createPlaylistInputSchemaSuite.cases
const publicInput = createPlaylistInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicInput)

describe('createPlaylistInputSchema', () => {
  it(caseTitle(cases.defaultVisibility), () => {
    const input = { title: '  復習用  ' }
    expect(validatePublicInput(input).valid).toBe(true)
    expect(createPlaylistInputSchema.parse(input)).toStrictEqual({
      title: '  復習用  ',
      privacyStatus: 'private',
    })
  })

  it(caseTitle(cases.advertisedDefault), () => {
    expect(publicInput).toMatchObject({
      required: ['title'],
      properties: { privacyStatus: { default: 'private' } },
    })
  })

  it.each(
    caseRows(cases.accepted, {
      private: { title: 'Review', privacyStatus: 'private' },
      unlisted: { title: 'Review', description: '', privacyStatus: 'unlisted' },
      public: { title: 'Review', description: 'First line\nSecond line', privacyStatus: 'public' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(createPlaylistInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingTitle: {},
      emptyTitle: { title: '' },
      blankTitle: { title: ' \t\n\u3000' },
      nullTitle: { title: null },
      numberTitle: { title: 1 },
      nullDescription: { title: 'Review', description: null },
      numberDescription: { title: 'Review', description: 1 },
      nullVisibility: { title: 'Review', privacyStatus: null },
      unknownVisibility: { title: 'Review', privacyStatus: 'unknown' },
      unknownKey: { title: 'Review', playlistId: 'PL123' },
      nullInput: null,
      arrayInput: [],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(createPlaylistInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.undefinedDescription), () => {
    expect(
      createPlaylistInputSchema.safeParse({ title: 'Review', description: undefined }).success,
    ).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    expectTypeOf<CreatePlaylistInput>().toEqualTypeOf<{
      title: string
      description?: string
      privacyStatus: 'private' | 'unlisted' | 'public'
    }>()
  })
})
