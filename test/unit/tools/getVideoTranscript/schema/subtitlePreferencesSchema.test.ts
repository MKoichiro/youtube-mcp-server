import { describe, expect, it } from 'vitest'

import { subtitlePreferencesSchema } from '#src/tools/getVideoTranscript/schema/subtitlePreferencesSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { subtitlePreferencesSchemaSuite } from '#test/cases/unit/tools/getVideoTranscript/schema/subtitlePreferencesSchema'

const cases = subtitlePreferencesSchemaSuite.cases

describe('subtitlePreferencesSchema', () => {
  it(caseTitle(cases.canonical), () => {
    const languages = Object.freeze(['EN-gb', 'en-GB', 'en', 'iw', 'he'])
    expect(subtitlePreferencesSchema.parse({ languages, subtitleType: 'manual' })).toStrictEqual({
      languages: ['en-GB', 'en', 'he'],
      subtitleType: 'manual',
    })
  })

  it.each(
    caseRows(cases.accepted, {
      neither: {},
      type: { subtitleType: 'automatic' },
      language: { languages: ['ja'] },
    }),
  )('$name', ({ data }) => {
    expect(subtitlePreferencesSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      empty: { languages: [] },
      single: { languages: 'ja' },
      missing: { languages: undefined },
      nullList: { languages: null },
      wrongType: { languages: ['ja', 12] },
      invalid: { languages: ['ja', 'en_US'] },
      spaces: { languages: [' en '] },
      undetermined: { languages: ['ja', 'und'] },
      regionOnly: { languages: ['und-US'] },
      kind: { subtitleType: 'translated' },
      nullKind: { subtitleType: null },
      undefinedKind: { subtitleType: undefined },
    }),
  )('$name', ({ data }) => {
    expect(subtitlePreferencesSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.schema), () => {
    const schema = subtitlePreferencesSchema.toJSONSchema({ io: 'input' })
    expect(schema.required ?? []).toEqual([])
    expect(schema.properties).toMatchObject({
      languages: { type: 'array', minItems: 1, items: { type: 'string' } },
      subtitleType: { type: 'string', enum: ['manual', 'automatic'] },
    })
  })
})
