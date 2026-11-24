import { describe, expect, it } from 'vitest'

import { failure, success } from '#lib/result/index'
import { parseLoginCallback } from '#src/auth/parseLoginCallback'
import { caseRows } from '#test/cases/helpers'
import { parseLoginCallbackSuite } from '#test/cases/unit/auth/parseLoginCallback'

const cases = parseLoginCallbackSuite.cases

describe('parseLoginCallback', () => {
  it.each(
    caseRows(cases.code, {
      plain: { query: 'state=example&code=sample', code: 'sample' },
      opaque: { query: 'scope=unused&code=%20a%2Bb%2F%3D%20&state=example', code: ' a+b/= ' },
    }),
  )('$name', ({ data: { query, code } }) => {
    expect(parseLoginCallback(new URLSearchParams(query), 'example')).toStrictEqual(success(code))
  })

  it.each(
    caseRows(cases.error, {
      denied: { error: 'access_denied', reason: 'access-denied' },
      other: { error: 'temporarily_unavailable', reason: 'authorization-failed' },
    }),
  )('$name', ({ data: { error, reason } }) => {
    const params = new URLSearchParams({
      state: 'example',
      error,
      error_description: 'private detail',
    })
    expect(parseLoginCallback(params, 'example')).toStrictEqual(failure(reason))
  })

  it.each(
    caseRows(cases.state, {
      missing: { query: 'code=sample', expected: 'example' },
      empty: { query: 'state=&code=sample', expected: 'example' },
      different: { query: 'state=other&error=access_denied', expected: 'example' },
      duplicate: { query: 'state=example&state=example&code=sample', expected: 'example' },
      conflicting: {
        query: 'state=example&state=other&code=sample&error=access_denied',
        expected: 'example',
      },
      emptyExpected: { query: 'state=&code=sample', expected: '' },
    }),
  )('$name', ({ data: { query, expected } }) => {
    expect(parseLoginCallback(new URLSearchParams(query), expected)).toStrictEqual(
      failure('state-mismatch'),
    )
  })

  it.each(
    caseRows(cases.malformed, {
      neither: '',
      both: 'code=sample&error=access_denied',
      emptyExtra: 'code=sample&error=',
      emptyCode: 'code=',
      blankCode: 'code=%20%09',
      emptyError: 'error=',
      blankError: 'error=%20%09',
      duplicateCode: 'code=sample&code=sample',
      duplicateError: 'error=access_denied&error=access_denied',
    }),
  )('$name', ({ data }) => {
    const params = new URLSearchParams(data)
    params.set('state', 'example')
    expect(parseLoginCallback(params, 'example')).toStrictEqual(failure('invalid-callback'))
  })
})
