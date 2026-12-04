import { describe, expect, expectTypeOf, it } from 'vitest'

import { languageTagSchema } from '#src/tools/languageTagSchema'
import { caseRows } from '#test/cases/helpers'
import { languageTagSchemaSuite } from '#test/cases/unit/tools/languageTagSchema'

const cases = languageTagSchemaSuite.cases

describe('languageTagSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      language: 'ja',
      scriptRegion: 'zh-Hans-CN',
      mixedCase: 'EN-us',
      unlisted: 'english',
    }),
  )('$name', ({ data }) => {
    const parsed = languageTagSchema.parse(data)
    expectTypeOf(parsed).toEqualTypeOf<string>()
    expect(parsed).toBe(data)
  })

  it.each(
    caseRows(cases.malformed, {
      empty: '',
      surroundingSpace: ' ja ',
      underscore: 'en_US',
    }),
  )('$name', ({ data }) => {
    const result = languageTagSchema.safeParse(data)
    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([
      {
        code: 'custom',
        path: [],
        message: 'Expected a BCP 47 language tag such as ja, en-GB, or zh-TW',
      },
    ])
  })

  it.each(
    caseRows(cases.nonString, {
      localeList: ['en'],
      null: null,
      undefined: undefined,
    }),
  )('$name', ({ data }) => {
    const result = languageTagSchema.safeParse(data)
    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([{ code: 'invalid_type', path: [] }])
  })
})
