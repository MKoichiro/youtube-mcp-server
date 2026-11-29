import { createHash } from 'node:crypto'

import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, vi } from 'vitest'

import { createGoogleLoginRequest } from '#src/auth/login/createGoogleLoginRequest'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createGoogleLoginRequestSuite } from '#test/cases/unit/auth/login/createGoogleLoginRequest'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = createGoogleLoginRequestSuite.cases
const config = { clientId: 'example-client', clientSecret: 'example-secret' }
const redirectUri = 'http://127.0.0.1:49152/'
const state = 'example-state'

/**
 * Checks the public error returned when preparing a login request fails.
 *
 * @param result - Result of attempting to prepare the request.
 * @returns No value.
 * @throws An assertion error for an unexpected result or exposed private information.
 */
const expectPreparationFailure = (result: Result<unknown>) => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(EN.AUTH_LOGIN_REQUEST_FAILED)
  expect(error.code).toBe(3216)
  expect(error.params).toStrictEqual({})
  expect(error).not.toHaveProperty('cause')
  expect(error.message).not.toContain(config.clientSecret)
  expect(error.message).not.toContain(state)
  expect(error.message).not.toContain(redirectUri)
  expect(error.message).not.toContain('example-verifier')
  expect(error.message).not.toContain('private diagnostic')
}

/**
 * Creates a login request from the test client configuration.
 *
 * @param expectedState - Expected OAuth state, defaulting to the test state.
 * @returns The prepared Google login request.
 * @throws Rejects with the application error if preparation fails.
 */
const createRequest = async (expectedState = state) => {
  const result = await createGoogleLoginRequest(config, redirectUri, expectedState)
  if (!result.ok) {
    throw result.error
  }
  return result.data
}

describe('createGoogleLoginRequest', () => {
  it(caseTitle(cases.consent), async () => {
    const request = await createRequest()
    const url = new URL(request.authorizationUrl)
    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.pathname).toBe('/o/oauth2/v2/auth')
    expect(url.searchParams.get('client_id')).toBe(config.clientId)
    expect(url.searchParams.get('redirect_uri')).toBe(redirectUri)
    expect(url.searchParams.get('state')).toBe(state)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('access_type')).toBe('offline')
    expect(url.searchParams.getAll('scope')).toStrictEqual([
      'https://www.googleapis.com/auth/youtube.force-ssl',
    ])
    expect(url.searchParams.get('prompt')?.split(' ').sort()).toStrictEqual([
      'consent',
      'select_account',
    ])
    expect(request.client).toBeInstanceOf(OAuth2Client)
    const clientParams = new URL(request.client.generateAuthUrl()).searchParams
    expect(clientParams.get('client_id')).toBe(config.clientId)
    expect(clientParams.get('redirect_uri')).toBe(redirectUri)
  })

  it(caseTitle(cases.proof), async () => {
    const { authorizationUrl, codeVerifier } = await createRequest()
    const { searchParams } = new URL(authorizationUrl)
    expect(codeVerifier).toMatch(/^[A-Za-z0-9._~-]{43,128}$/u)
    const challenge = createHash('sha256').update(codeVerifier).digest('base64url')
    expect(searchParams.get('code_challenge_method')).toBe('S256')
    expect(searchParams.get('code_challenge')).toBe(challenge)
    expect(searchParams.has('code_verifier')).toBe(false)
    expect(searchParams.has('client_secret')).toBe(false)
    expect(authorizationUrl).not.toContain(codeVerifier)
    expect(authorizationUrl).not.toContain(config.clientSecret)
  })

  it(caseTitle(cases.independent), async () => {
    const [first, second] = await Promise.all([createRequest(), createRequest('another-state')])
    expect(first.client).not.toBe(second.client)
    expect(first.codeVerifier).not.toBe(second.codeVerifier)
    const firstParams = new URL(first.authorizationUrl).searchParams
    const secondParams = new URL(second.authorizationUrl).searchParams
    expect(firstParams.get('state')).toBe(state)
    expect(secondParams.get('state')).toBe('another-state')
    expect(firstParams.get('code_challenge')).not.toBe(secondParams.get('code_challenge'))
  })

  it(caseTitle(cases.emptyState), async () => {
    using generate = vi.spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
    expectPreparationFailure(await createGoogleLoginRequest(config, redirectUri, ''))
    expect(generate).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.missingChallenge, {
      omitted: { codeVerifier: 'example-verifier' },
      empty: { codeVerifier: 'example-verifier', codeChallenge: '' },
    }),
  )('$name', async ({ data }) => {
    using proof = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockResolvedValue(data)
    using generateUrl = vi.spyOn(OAuth2Client.prototype, 'generateAuthUrl')
    expectPreparationFailure(await createGoogleLoginRequest(config, redirectUri, state))
    expect(proof).toHaveBeenCalledOnce()
    expect(generateUrl).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.proofError), async () => {
    using generate = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockRejectedValue(new Error('private diagnostic'))
    expectPreparationFailure(await createGoogleLoginRequest(config, redirectUri, state))
    expect(generate).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.urlError), async () => {
    using generate = vi.spyOn(OAuth2Client.prototype, 'generateAuthUrl').mockImplementation(() => {
      throw new Error('private diagnostic')
    })
    expectPreparationFailure(await createGoogleLoginRequest(config, redirectUri, state))
    expect(generate).toHaveBeenCalledOnce()
  })
})
