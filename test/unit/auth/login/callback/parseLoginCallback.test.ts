import { describe, expect, it } from 'vitest'

import { parseLoginCallback } from '#src/auth/login/callback/parseLoginCallback'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows } from '#test/cases/helpers'
import { parseLoginCallbackSuite } from '#test/cases/unit/auth/login/callback/parseLoginCallback'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseLoginCallbackSuite.cases

/**
 * Checks that an invalid callback yields a sanitized authentication error.
 *
 * @param params - Query parameters received by the callback.
 * @param expectedState - OAuth state expected by the pending login.
 * @param reason - Expected classification of the invalid callback.
 * @returns No value.
 * @throws An assertion error if the failure or its public diagnostics differ.
 */
const expectInvalidCallback = (
  params: URLSearchParams,
  expectedState: string,
  reason: 'state-mismatch' | 'invalid-parameters',
) => {
  const failure = expectFailureResult(parseLoginCallback(params, expectedState))
  expect(failure).toBeInstanceOf(AppError)
  expect(failure.name).toBe(EN.AUTH_CALLBACK_INVALID)
  expect(failure.code).toBe(3219)
  expect(failure.params).toStrictEqual({ reason })
  expect(failure).not.toHaveProperty('cause')
  expect(failure.message).not.toMatch(/example|other-state|sample|access_denied/u)
}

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
      denied: { error: 'access_denied', name: EN.AUTH_CONSENT_DENIED, code: 3220 },
      other: { error: 'temporarily_unavailable', name: EN.AUTH_CONSENT_FAILED, code: 3221 },
    }),
  )('$name', ({ data: { error, name, code } }) => {
    const params = new URLSearchParams({
      state: 'example',
      error,
      error_description: 'private detail',
    })
    const failure = expectFailureResult(parseLoginCallback(params, 'example'))
    expect(failure).toBeInstanceOf(AppError)
    expect(failure.name).toBe(name)
    expect(failure.code).toBe(code)
    expect(failure.params).toStrictEqual({})
    expect(failure).not.toHaveProperty('cause')
    expect(failure.message).not.toContain(error)
    expect(failure.message).not.toContain('private detail')
    expect(failure.message).not.toContain('example')
  })

  it.each(
    caseRows(cases.state, {
      missing: { query: 'code=sample', expected: 'example' },
      empty: { query: 'state=&code=sample', expected: 'example' },
      different: { query: 'state=other-state&error=access_denied', expected: 'example' },
      duplicate: { query: 'state=example&state=example&code=sample', expected: 'example' },
      conflicting: {
        query: 'state=example&state=other-state&code=sample&error=access_denied',
        expected: 'example',
      },
      emptyExpected: { query: 'state=&code=sample', expected: '' },
    }),
  )('$name', ({ data: { query, expected } }) => {
    expectInvalidCallback(new URLSearchParams(query), expected, 'state-mismatch')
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
    expectInvalidCallback(params, 'example', 'invalid-parameters')
  })
})
