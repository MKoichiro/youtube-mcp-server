import { describe, expect, it } from 'vitest'

import { videoGlobalOptionsSchema } from '#src/tools/getVideoInfo/schema/inputSchema'
import { caseRows } from '#test/cases/helpers'
import { inputSchemaSuite } from '#test/cases/unit/tools/getVideoInfo/schema/inputSchema'

const cases = inputSchemaSuite.cases

describe('videoGlobalOptionsSchema', () => {
  // Validate the format while preserving the exact string passed to the API.
  it.each(
    caseRows(cases.acceptedLanguages, {
      languageOnly: 'ja',
      languageAndRegion: 'en-US',
      languageAndScript: 'zh-Hans',
      nonCanonicalCase: 'EN-us',
      wellFormedName: 'english',
    }),
  )('$name', ({ data: language }) => {
    expect(videoGlobalOptionsSchema.parse({ language })).toEqual({ language })
  })

  // Report the failure location and a valid example so the client can correct its input.
  it.each(
    caseRows(cases.rejectedLanguages, {
      empty: '',
      whitespace: 'en US',
      underscore: 'ja_JP',
      nonAscii: '日本語',
      symbols: '???',
    }),
  )('$name', ({ data: language }) => {
    const result = videoGlobalOptionsSchema.safeParse({ language })

    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([
      {
        path: ['language'],
        message: 'Expected a BCP 47 language tag such as ja, en-GB, or zh-TW',
      },
    ])
  })
})
