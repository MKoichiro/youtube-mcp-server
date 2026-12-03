import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type UpdatePlaylistInput,
  updatePlaylistInputSchema,
} from '#src/tools/updatePlaylist/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { updatePlaylistInputSchemaSuite } from '#test/cases/unit/tools/updatePlaylist/schema/inputSchema'

const cases = updatePlaylistInputSchemaSuite.cases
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
        title: 'Review',
        description: '',
        privacyStatus: 'unlisted',
      },
    }),
  )('$name', ({ data }) => {
    expect(updatePlaylistInputSchema.parse(data)).toStrictEqual(data)
  })

  it(caseTitle(cases.noEdits), () => {
    const result = updatePlaylistInputSchema.safeParse({ playlist })
    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([
      { path: [], message: 'Provide at least one of title, description, or privacyStatus.' },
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

  it(caseTitle(cases.publicSchema), () => {
    const schema = updatePlaylistInputSchema.toJSONSchema({ io: 'input' })
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['playlist'],
      minProperties: 2,
      properties: {
        playlist: { type: 'string' },
        title: { type: 'string', pattern: '\\S' },
        description: { type: 'string' },
        privacyStatus: { type: 'string', enum: ['private', 'unlisted', 'public'] },
      },
    })
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual([
      'description',
      'playlist',
      'privacyStatus',
      'title',
    ])
    expect(schema.properties?.privacyStatus).not.toHaveProperty('default')
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof updatePlaylistInputSchema.parse>
    type Valid =
      | { playlist: string; title: string }
      | { playlist: string; description: string }
      | { playlist: string; privacyStatus: 'private' | 'unlisted' | 'public' }
      | { playlist: string; title: string; description: string; privacyStatus: 'private' }
    type Invalid =
      | { playlist: string }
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
