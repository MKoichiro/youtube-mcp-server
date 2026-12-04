import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type UpdatePlaylistInput,
  updatePlaylistInputSchema,
} from '#src/tools/updatePlaylist/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { updatePlaylistInputSchemaSuite } from '#test/cases/unit/tools/updatePlaylist/schema/inputSchema'

const cases = updatePlaylistInputSchemaSuite.cases
const publicSchema = updatePlaylistInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const playlist = 'PLstudy'

describe('updatePlaylistInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      rename: { playlist, title: '  Next study  ' },
      clear: { playlist, description: '' },
      spaces: { playlist, description: '   ' },
      multiline: { playlist, description: ' before\nafter ' },
      private: { playlist, privacyStatus: 'private' },
      unlisted: { playlist, privacyStatus: 'unlisted' },
      public: { playlist, privacyStatus: 'public' },
      combined: {
        playlist: 'https://www.youtube.com/playlist?list=PLstudy',
        originalLanguage: 'EN-us',
        targetLanguage: 'ja',
        title: 'Review',
        description: '',
        privacyStatus: 'unlisted',
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(updatePlaylistInputSchema.parse(data)).toStrictEqual(data)
  })

  it(caseTitle(cases.noEdits), () => {
    const result = updatePlaylistInputSchema.safeParse({ playlist })
    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([
      {
        path: [],
        message: 'Provide at least one of title, description, privacyStatus, or originalLanguage.',
      },
    ])
  })

  it.each(
    caseRows(cases.rejected, {
      missingPlaylist: { title: 'Review' },
      invalidPlaylist: { playlist: null, title: 'Review' },
      emptyTitle: { playlist, title: '', privacyStatus: 'public' },
      blankTitle: { playlist, title: ' \t ' },
      nullTitle: { playlist, title: null, privacyStatus: 'private' },
      nullDescription: { playlist, title: 'Review', description: null },
      nullVisibility: { playlist, title: 'Review', privacyStatus: null },
      undefinedTitle: { playlist, description: '', title: undefined },
      undefinedDescription: { playlist, description: undefined, privacyStatus: 'public' },
      undefinedVisibility: { playlist, title: 'Review', privacyStatus: undefined },
      numericDescription: { playlist, description: 0 },
      unknownVisibility: { playlist, privacyStatus: 'friends' },
      unknownKey: { playlist, title: 'Review', extra: true },
    }),
  )('$name', ({ data }) => {
    expect(updatePlaylistInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.fieldCombinations), () => {
    const samples = {
      title: 'Review',
      description: '',
      privacyStatus: 'private',
      originalLanguage: 'EN-us',
      targetLanguage: 'ja',
    }
    const combinations: Record<string, string>[] = [{}]
    for (const [key, value] of Object.entries(samples)) {
      combinations.push(...combinations.map((fields) => ({ ...fields, [key]: value })))
    }
    expect(combinations).toHaveLength(32)
    for (const fields of combinations) {
      const input = { playlist, ...fields }
      const expected = Object.keys(fields).some((key) => key !== 'targetLanguage')
      const parsed = updatePlaylistInputSchema.safeParse(input)
      expect(parsed.success, JSON.stringify(input)).toBe(expected)
      expect(validatePublicInput(input).valid, JSON.stringify(input)).toBe(expected)
      if (parsed.success) {
        expect(parsed.data).toStrictEqual(input)
      }
    }
  })

  it.each(
    caseRows(cases.invalidLanguage, {
      original: 'originalLanguage',
      target: 'targetLanguage',
    } as const),
  )('$name', ({ data: key }) => {
    for (const value of ['en_US', ' ja ', '', null, 12, undefined]) {
      const input = { playlist, title: 'Review', [key]: value }
      const result = updatePlaylistInputSchema.safeParse(input)
      expect(result.success).toBe(false)
      expect(result.error?.issues).toMatchObject([{ path: [key] }])
      if (value === null || typeof value === 'number') {
        expect(validatePublicInput(input).valid).toBe(false)
      }
    }
  })

  it(caseTitle(cases.publicSchema), () => {
    const schema = publicSchema
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['playlist'],
      properties: {
        playlist: { type: 'string' },
        targetLanguage: { type: 'string' },
        originalLanguage: { type: 'string' },
        title: { type: 'string', pattern: '\\S' },
        description: { type: 'string' },
        privacyStatus: { type: 'string', enum: ['private', 'unlisted', 'public'] },
      },
    })
    expect(schema.anyOf).toHaveLength(4)
    expect(schema.anyOf).toEqual(
      expect.arrayContaining([
        { required: ['title'] },
        { required: ['description'] },
        { required: ['privacyStatus'] },
        { required: ['originalLanguage'] },
      ]),
    )
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual([
      'description',
      'originalLanguage',
      'playlist',
      'privacyStatus',
      'targetLanguage',
      'title',
    ])
    expect(schema).not.toHaveProperty('properties.privacyStatus.default')
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof updatePlaylistInputSchema.parse>
    type Valid =
      | { playlist: string; originalLanguage: string }
      | { playlist: string; targetLanguage: string; privacyStatus: 'private' }
      | { playlist: string; originalLanguage: string; targetLanguage: string; description: '' }
      | { playlist: string; title: string }
      | { playlist: string; description: string }
      | { playlist: string; privacyStatus: 'private' | 'unlisted' | 'public' }
      | { playlist: string; title: string; description: string; privacyStatus: 'private' }
    type Invalid =
      | { playlist: string }
      | { playlist: string; targetLanguage: string }
      | { playlist: string; targetLanguage: null; title: string }
      | { playlist: string; targetLanguage: undefined; description: string }
      | { playlist: string; originalLanguage: undefined; title: string }
      | { playlist: string; originalLanguage: number; title: string }
      | { title: string }
      | { playlist: string; title: null; description: string }
      | { playlist: string; title: string; description: undefined }
      | { playlist: string; privacyStatus: 'friends' }

    expectTypeOf<Valid>().toExtend<Parsed>()
    expectTypeOf<Parsed>().toExtend<UpdatePlaylistInput>()
    expectTypeOf<UpdatePlaylistInput>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
