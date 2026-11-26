import { describe, expect, it } from 'vitest'

import { normalizePlaylistId } from '#src/playlistId'
import { caseRows } from '#test/cases/helpers'
import { normalizePlaylistIdSuite } from '#test/cases/unit/normalizePlaylistId'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = normalizePlaylistIdSuite.cases
const page = 'https://www.youtube.com/playlist'
const id = 'PL123_456-789'

describe('normalizePlaylistId', () => {
  it.each(
    caseRows(cases.direct, {
      single: 'A',
      punctuation: id,
      digits: '0123456789',
    }),
  )('$name', ({ data }) => {
    expect(normalizePlaylistId(data)).toEqual({ ok: true, data })
  })

  it.each(
    caseRows(cases.url, {
      canonical: `${page}?list=${id}`,
      share: `${page}?si=share&list=${id}&feature=shared#section`,
      escaped: `${page}?list=PL123%5F456%2D789`,
      standardOrigin: `HTTPS://WWW.YOUTUBE.COM:443/playlist?list=${id}`,
    }),
  )('$name', ({ data }) => {
    expect(normalizePlaylistId(data)).toEqual({ ok: true, data: id })
  })

  it.each(
    caseRows(cases.invalid, {
      empty: '',
      space: `${id} `,
      encodedId: 'PL%5F123',
      unicode: '再生リスト',
      missingSlash: 'https:/www.youtube.com/playlist?list=A',
      backslash: 'https://www.youtube.com\\playlist?list=A',
      whitespace: `${page}?list=A\nB`,
      parseFailure: 'https://[',
      http: 'http://www.youtube.com/playlist?list=A',
      bareHost: 'https://youtube.com/playlist?list=A',
      otherHost: 'https://example.com/playlist?list=A',
      port: 'https://www.youtube.com:444/playlist?list=A',
      credentials: 'https://user:pass@www.youtube.com/playlist?list=A',
      watch: 'https://www.youtube.com/watch?v=01234567890&list=A',
      noList: `${page}?si=share`,
      emptyList: `${page}?list=`,
      repeated: `${page}?list=A&list=A`,
      encodedKey: `${page}?list=A&li%73t=B`,
      plus: `${page}?list=A+B`,
      slashValue: `${page}?list=A%2FB`,
      doubleEscape: `${page}?list=A%252DB`,
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(normalizePlaylistId(data))
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST')
    expect(error.code).toBe(2007)
  })
})
