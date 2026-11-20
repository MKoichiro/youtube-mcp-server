import { describe, expect, it } from 'vitest'

import { normalizeSubtitleLanguage, readLanguageCode } from '#src/ytDlp/subtitles/subtitleLanguage'
import { caseRows } from '#test/cases/helpers'
import { subtitleLanguageSuite } from '#test/cases/unit/ytDlp/subtitles/subtitleLanguage'

const cases = subtitleLanguageSuite.cases

describe('normalizeSubtitleLanguage', () => {
  it.each(
    caseRows(cases.normalizedLanguage, {
      canonical: { value: ' ZH-hant-tw ', expected: 'zh-Hant-TW' },
      missing: { value: null, expected: null },
      malformed: { value: 'en_US', expected: null },
      undetermined: { value: 'und', expected: null },
    }),
  )('$name', ({ data }) => {
    expect(normalizeSubtitleLanguage(data.value)).toBe(data.expected)
  })
})

describe('readLanguageCode', () => {
  it.each(
    caseRows(cases.languageParts, {
      mixedCase: { value: 'EN-us', expected: { full: 'en-US', primary: 'en' } },
      otherRegion: { value: 'en-GB', expected: { full: 'en-GB', primary: 'en' } },
      script: { value: ' ZH-hant-tw ', expected: { full: 'zh-Hant-TW', primary: 'zh' } },
      unknownRegion: { value: 'und-US', expected: null },
      blank: { value: '  ', expected: null },
    }),
  )('$name', ({ data }) => {
    expect(readLanguageCode(data.value)).toStrictEqual(data.expected)
  })
})
