import { describe, expect, it } from 'vitest'

import { parseGoogleTokenResponse } from '#src/auth/parseGoogleTokenResponse'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseGoogleTokenResponseSuite } from '#test/cases/unit/auth/parseGoogleTokenResponse'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = parseGoogleTokenResponseSuite.cases
const tokens = { token_type: 'Bearer', access_token: 'example-access' }
const readScope = 'https://www.googleapis.com/auth/youtube.readonly'
const writeScope = 'https://www.googleapis.com/auth/youtube.force-ssl'

describe('parseGoogleTokenResponse', () => {
  it(caseTitle(cases.issued), () => {
    const response = {
      ...tokens,
      token_type: 'bEaReR',
      refresh_token: 'example-refresh',
      scope: `email ${readScope} ${writeScope} profile`,
      id_token: 'example-id',
      expiry_date: 1000,
    }
    expect(parseGoogleTokenResponse(response)).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: 'example-refresh',
        grantedScopes: ['email', readScope, writeScope, 'profile'],
      }),
    )
  })

  it.each(
    caseRows(cases.scopes, {
      omitted: { fields: {}, expected: null },
      undefined: { fields: { scope: undefined }, expected: null },
      unrelated: { fields: { scope: 'email' }, expected: ['email'] },
      read: { fields: { scope: readScope }, expected: [readScope] },
      write: { fields: { scope: writeScope }, expected: [writeScope] },
      spaces: {
        fields: { scope: ` ${readScope}  ${writeScope} ${readScope} ` },
        expected: [readScope, writeScope, readScope],
      },
      blank: { fields: { scope: '   ' }, expected: [] },
      tab: { fields: { scope: `email\t${readScope}` }, expected: [`email\t${readScope}`] },
    }),
  )('$name', ({ data }) => {
    expect(parseGoogleTokenResponse({ ...tokens, ...data.fields })).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: null,
        grantedScopes: data.expected,
      }),
    )
  })

  it.each(
    caseRows(cases.refresh, {
      explicitNull: null,
      explicitUndefined: undefined,
      replacement: 'example-replacement',
    }),
  )('$name', ({ data }) => {
    expect(parseGoogleTokenResponse({ ...tokens, refresh_token: data })).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: data ?? null,
        grantedScopes: null,
      }),
    )
  })

  it.each(
    caseRows(cases.invalid, {
      nullScope: { ...tokens, scope: null },
      emptyScope: { ...tokens, scope: '' },
      arrayScope: { ...tokens, scope: [readScope] },
      missingResponse: null,
      array: [tokens],
      wrappedResponse: { tokens },
      missingTokens: {},
      missingType: { access_token: tokens.access_token },
      otherType: { ...tokens, token_type: 'Basic' },
      missingAccess: { token_type: 'Bearer' },
      emptyAccess: { ...tokens, access_token: '' },
      spaceInAccess: { ...tokens, access_token: 'example access' },
      numericAccess: { ...tokens, access_token: 7 },
      emptyRefresh: { ...tokens, refresh_token: '' },
      invalidRefresh: { ...tokens, refresh_token: 'has whitespace' },
      trailingNewline: { ...tokens, refresh_token: 'example-refresh\n' },
      numericRefresh: { ...tokens, refresh_token: 7 },
    }),
  )('$name', ({ data }) => {
    expectAuthFailure(parseGoogleTokenResponse(data), EN.AUTH_TOKEN_RESPONSE_INVALID, 3226)
  })
})
