import { describe, expect, it } from 'vitest'

import { parseGoogleLoginTokens } from '#src/auth/login/parseGoogleLoginTokens'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseGoogleLoginTokensSuite } from '#test/cases/unit/auth/login/parseGoogleLoginTokens'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseGoogleLoginTokensSuite.cases
const requestedScope = 'https://www.googleapis.com/auth/youtube.readonly'
const tokens = { token_type: 'Bearer', access_token: 'example-access' }

describe('parseGoogleLoginTokens', () => {
  it(caseTitle(cases.issued), () => {
    const result = parseGoogleLoginTokens(
      {
        ...tokens,
        token_type: 'bEaReR',
        refresh_token: 'example-refresh',
        scope: `email ${requestedScope} profile`,
        id_token: 'private-id',
        expiry_date: 1000,
      },
      requestedScope,
    )
    expect(result).toStrictEqual(
      success({ accessToken: tokens.access_token, refreshToken: 'example-refresh' }),
    )
  })

  it.each(
    caseRows(cases.noRefresh, {
      omitted: { ...tokens, scope: requestedScope },
      null: { ...tokens, refresh_token: null },
      undefined: { ...tokens, refresh_token: undefined },
    }),
  )('$name', ({ data }) => {
    expect(parseGoogleLoginTokens(data, requestedScope)).toStrictEqual(
      success({ accessToken: tokens.access_token, refreshToken: null }),
    )
  })

  it.each(
    caseRows(cases.malformed, {
      missingResponse: null,
      array: [tokens],
      wrappedResponse: { tokens },
      missingType: { access_token: tokens.access_token },
      otherType: { ...tokens, token_type: 'Basic' },
      missingAccess: { token_type: 'Bearer' },
      emptyAccess: { ...tokens, access_token: '' },
      spaceInAccess: { ...tokens, access_token: 'example access' },
      numericAccess: { ...tokens, access_token: 7 },
      emptyRefresh: { ...tokens, refresh_token: '' },
      spaceInRefresh: { ...tokens, refresh_token: 'example-refresh\n' },
      numericRefresh: { ...tokens, refresh_token: 7 },
      emptyScope: { ...tokens, scope: '' },
      nullScope: { ...tokens, scope: null },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(parseGoogleLoginTokens(data, requestedScope))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.AUTH_TOKEN_RESPONSE_INVALID)
    expect(error.code).toBe(3226)
    expect(error.params).toStrictEqual({})
    expect(error).not.toHaveProperty('cause')
  })

  it.each(
    caseRows(cases.deniedScope, {
      other: 'email',
      substring: `${requestedScope}.extra`,
      wrongCase: requestedScope.toUpperCase(),
      tab: `email\t${requestedScope}`,
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(
      parseGoogleLoginTokens(
        { ...tokens, scope: data, refresh_token: 'example-refresh' },
        requestedScope,
      ),
    )
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.AUTH_SCOPE_NOT_GRANTED)
    expect(error.code).toBe(3227)
    expect(error.params).toStrictEqual({})
    expect(error).not.toHaveProperty('cause')
  })
})
