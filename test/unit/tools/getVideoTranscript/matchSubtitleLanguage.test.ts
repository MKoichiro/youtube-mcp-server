import { describe, expect, it } from 'vitest'

import { matchSubtitleLanguage } from '#src/tools/getVideoTranscript/matchSubtitleLanguage'
import { caseRows } from '#test/cases/helpers'
import { matchSubtitleLanguageSuite } from '#test/cases/unit/tools/getVideoTranscript/matchSubtitleLanguage'

const cases = matchSubtitleLanguageSuite.cases

describe('matchSubtitleLanguage', () => {
  it.each(
    caseRows(cases.match, {
      exact: ['ja', 'ja'],
      language: ['en', 'en-GB'],
      region: ['en-GB', 'en-Latn-GB'],
      script: ['zh-Hant', 'zh-Hant-TW'],
      both: ['zh-Hant-TW', 'zh-Hant-TW'],
      variant: ['de-CH-1901', 'de-CH-1901'],
      extra: ['de-CH', 'de-CH-1901'],
      extension: ['en-u-ca-gregory', 'en-u-ca-gregory'],
    } as const),
  )('$name', ({ data: [requested, language] }) => {
    expect(matchSubtitleLanguage(requested, language)).toBe(true)
  })

  it.each(
    caseRows(cases.mismatch, {
      unknown: ['en', null],
      other: ['ja', 'en'],
      region: ['en-GB', 'en'],
      otherRegion: ['en-GB', 'en-US'],
      script: ['zh-Hant', 'zh-TW'],
      otherScript: ['zh-Hant', 'zh-Hans'],
      noRegion: ['zh-Hant-TW', 'zh-Hant'],
      noScript: ['zh-Hant-TW', 'zh-TW'],
      variant: ['de-CH-1901', 'de-CH'],
      extension: ['en-u-ca-gregory', 'en-u-ca-iso8601'],
    } as const),
  )('$name', ({ data: [requested, language] }) => {
    expect(matchSubtitleLanguage(requested, language)).toBe(false)
  })
})
