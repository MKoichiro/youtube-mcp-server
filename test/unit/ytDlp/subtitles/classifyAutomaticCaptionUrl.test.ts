import { describe, expect, it } from 'vitest'

import { classifyAutomaticCaptionUrl } from '#src/ytDlp/subtitles/classifyAutomaticCaptionUrl'
import { caseRows } from '#test/cases/helpers'
import { classifyAutomaticCaptionUrlSuite } from '#test/cases/unit/ytDlp/subtitles/classifyAutomaticCaptionUrl'

const cases = classifyAutomaticCaptionUrlSuite.cases
const endpoint = 'https://www.youtube.com/api/timedtext'

describe('classifyAutomaticCaptionUrl', () => {
  it.each(
    caseRows(cases.original, {
      language: { query: 'lang=en-US&kind=asr', language: 'en-US' },
      noLanguage: { query: 'kind=asr', language: null },
      emptyLanguage: { query: 'kind=asr&lang=', language: null },
    }),
  )('$name', ({ data }) => {
    expect(classifyAutomaticCaptionUrl(endpoint + '?' + data.query)).toStrictEqual({
      kind: 'original',
      language: data.language,
    })
  })

  it.each(
    caseRows(cases.translated, {
      asr: 'kind=asr&lang=en&tlang=ja',
      noKind: 'tlang=ja',
    }),
  )('$name', ({ data }) => {
    expect(classifyAutomaticCaptionUrl(endpoint + '?' + data)).toStrictEqual({ kind: 'translated' })
  })

  it.each(
    caseRows(cases.unidentified, {
      noKind: 'lang=en',
      otherKind: 'kind=standard&lang=en',
      emptyTarget: 'kind=asr&lang=en&tlang=',
    }),
  )('$name', ({ data }) => {
    expect(classifyAutomaticCaptionUrl(endpoint + '?' + data)).toStrictEqual({ kind: 'unknown' })
  })

  it.each(
    caseRows(cases.otherUrl, {
      host: 'https://captions.example.com/api/timedtext?lang=en&kind=asr',
      scheme: 'http://www.youtube.com/api/timedtext?lang=en&kind=asr',
      port: 'https://www.youtube.com:8443/api/timedtext?tlang=ja',
      path: 'https://www.youtube.com/manifest/captions?kind=asr&lang=en',
      malformed: 'invalid URL',
      relative: '/api/timedtext?kind=asr&lang=en',
      empty: '',
      null: null,
      omitted: undefined,
    }),
  )('$name', ({ data }) => {
    expect(classifyAutomaticCaptionUrl(data)).toStrictEqual({ kind: 'unknown' })
  })
})
