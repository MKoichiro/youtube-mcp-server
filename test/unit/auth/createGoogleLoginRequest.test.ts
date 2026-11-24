import { createHash } from 'node:crypto'

import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, vi } from 'vitest'

import { failure } from '#lib/result/index'
import { createGoogleLoginRequest } from '#src/auth/createGoogleLoginRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createGoogleLoginRequestSuite } from '#test/cases/unit/auth/createGoogleLoginRequest'

const cases = createGoogleLoginRequestSuite.cases
const config = { clientId: 'example-client', clientSecret: 'example-secret' }
const redirectUri = 'http://127.0.0.1:49152/'
const state = 'example-state'
const failed = failure('login-request-failed')

const createRequest = async (expectedState = state) => {
  const result = await createGoogleLoginRequest(config, redirectUri, expectedState)
  if (!result.ok) {
    throw new Error(result.error)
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
    expect(url.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/youtube.readonly')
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
    expect(await createGoogleLoginRequest(config, redirectUri, '')).toStrictEqual(failed)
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
    expect(await createGoogleLoginRequest(config, redirectUri, state)).toStrictEqual(failed)
    expect(proof).toHaveBeenCalledOnce()
    expect(generateUrl).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.proofError), async () => {
    using generate = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockRejectedValue(new Error('private diagnostic'))
    expect(await createGoogleLoginRequest(config, redirectUri, state)).toStrictEqual(failed)
    expect(generate).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.urlError), async () => {
    using generate = vi.spyOn(OAuth2Client.prototype, 'generateAuthUrl').mockImplementation(() => {
      throw new Error('private diagnostic')
    })
    expect(await createGoogleLoginRequest(config, redirectUri, state)).toStrictEqual(failed)
    expect(generate).toHaveBeenCalledOnce()
  })
})
