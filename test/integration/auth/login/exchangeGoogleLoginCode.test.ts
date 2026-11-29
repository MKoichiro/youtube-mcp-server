import { AuthClient } from 'google-auth-library'
import { describe, expect, it, vi } from 'vitest'

import { createGoogleLoginRequest } from '#src/auth/login/createGoogleLoginRequest'
import { exchangeGoogleLoginCode } from '#src/auth/login/exchangeGoogleLoginCode'
import { AppError, ERROR_NAMES as EN, type ErrorName } from '#src/errors/index'
import { type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { exchangeGoogleLoginCodeSuite } from '#test/cases/integration/auth/login/exchangeGoogleLoginCode'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = exchangeGoogleLoginCodeSuite.cases
const config = { clientId: 'example-client', clientSecret: 'example-secret' }
const redirectUri = 'http://127.0.0.1:49152/'
const code = 'example+code/with=symbols'
const readScope = 'https://www.googleapis.com/auth/youtube.readonly'
const writeScope = 'https://www.googleapis.com/auth/youtube.force-ssl'
const tokenUrl = new URL('https://oauth2.googleapis.com/token')
const infoUrl = new URL('https://oauth2.googleapis.com/tokeninfo')
const tokens = {
  token_type: 'Bearer',
  access_token: 'example-access',
  refresh_token: 'example-refresh',
}

/**
 * Assert the public details of a code exchange error.
 *
 * @param result - Exchange outcome under test.
 * @param name - Expected error name.
 * @param expectedCode - Expected numeric code.
 * @returns No value.
 * @throws If the result succeeds or its error fields differ from the expectation.
 */
const expectExchangeFailure = (result: Result<unknown>, name: ErrorName, expectedCode: number) => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(expectedCode)
  expect(error.params).toStrictEqual({})
  expect(error).not.toHaveProperty('cause')
}

/**
 * Build a login request and replace the SDK transport for code exchange.
 *
 * @param fetchImplementation - Fetch implementation used for Google's response.
 * @param signal - Optional signal passed to the login request. Omit to exercise uncanceled requests.
 * @returns The prepared login request.
 * @throws The application error when request creation fails.
 */
const prepare = async (fetchImplementation: typeof fetch, signal?: AbortSignal) => {
  const result = await createGoogleLoginRequest(config, redirectUri, 'example-state', signal)
  if (!result.ok) {
    throw result.error
  }
  result.data.client.transporter.defaults.fetchImplementation = fetchImplementation
  return result.data
}

describe('exchangeGoogleLoginCode', () => {
  it(caseTitle(cases.exchange), async () => {
    using log = vi.spyOn(AuthClient.log, 'info')
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ ...tokens, scope: readScope }))
    const request = await prepare(send)
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        access: 'readOnly',
      }),
    )
    expect(send).toHaveBeenCalledOnce()
    const [url, options] = send.mock.calls[0]!
    expect(url).toStrictEqual(tokenUrl)
    expect(options?.method).toBe('POST')
    expect(options?.redirect).toBe('error')
    if (!(options?.body instanceof URLSearchParams)) {
      throw new Error('Expected a URL-encoded authorization code request.')
    }
    expect(Object.fromEntries(options.body)).toStrictEqual({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      code_verifier: request.codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    })
    expect(log).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.writeAccess), async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        token_type: 'Bearer',
        access_token: tokens.access_token,
        scope: writeScope,
      }),
    )
    const request = await prepare(send)
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(
      success({ accessToken: tokens.access_token, refreshToken: null, access: 'readWrite' }),
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.lookup, {
      read: { scope: readScope, access: 'readOnly' },
      write: { scope: writeScope, access: 'readWrite' },
    }),
  )('$name', async ({ data }) => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(tokens))
      .mockResolvedValueOnce(Response.json({ scope: data.scope }))
    const request = await prepare(send)
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        access: data.access,
      }),
    )
    expect(send.mock.calls.map(([url]) => url)).toStrictEqual([tokenUrl, infoUrl])
    const [, options] = send.mock.calls[1]!
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer ' + tokens.access_token)
    expect(options?.redirect).toBe('error')
  })

  it.each(
    caseRows(cases.lookupFailure, {
      denied: {
        body: { scope: 'email' },
        status: 200,
        name: EN.AUTH_SCOPE_NOT_GRANTED,
        code: 3227,
      },
      unavailable: {
        body: { error: 'private diagnostic' },
        status: 503,
        name: EN.AUTH_TOKEN_EXCHANGE_FAILED,
        code: 3223,
      },
    }),
  )('$name', async ({ data }) => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(tokens))
      .mockResolvedValueOnce(Response.json(data.body, { status: data.status }))
    const request = await prepare(send)
    expectExchangeFailure(await exchangeGoogleLoginCode(request, code), data.name, data.code)
    expect(send.mock.calls.map(([url]) => url)).toStrictEqual([tokenUrl, infoUrl])
  })

  it.each(
    caseRows(cases.tokenResponse, {
      invalid: { body: { token_type: 'Bearer' }, name: EN.AUTH_TOKEN_RESPONSE_INVALID, code: 3226 },
      emptyScope: {
        body: { ...tokens, scope: '' },
        name: EN.AUTH_TOKEN_RESPONSE_INVALID,
        code: 3226,
      },
      scope: { body: { ...tokens, scope: 'email' }, name: EN.AUTH_SCOPE_NOT_GRANTED, code: 3227 },
    }),
  )('$name', async ({ data }) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(data.body))
    const request = await prepare(send)
    expectExchangeFailure(await exchangeGoogleLoginCode(request, code), data.name, data.code)
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.http, { denied: 403, unavailable: 503 }))(
    '$name',
    async ({ data: status }) => {
      using infoLog = vi.spyOn(AuthClient.log, 'info')
      using errorLog = vi.spyOn(AuthClient.log, 'error')
      const send = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ error: 'private diagnostic' }, { status }))
      const request = await prepare(send)
      expectExchangeFailure(
        await exchangeGoogleLoginCode(request, code),
        EN.AUTH_TOKEN_EXCHANGE_FAILED,
        3223,
      )
      expect(send).toHaveBeenCalledOnce()
      expect(infoLog).not.toHaveBeenCalled()
      expect(errorLog).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.connection), async () => {
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error('private transport diagnostic'))
    const request = await prepare(send)
    expectExchangeFailure(
      await exchangeGoogleLoginCode(request, code),
      EN.AUTH_TOKEN_EXCHANGE_FAILED,
      3223,
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.stopped, {
      caller: {
        lookup: false,
        source: 'caller',
        reason: new Error('Private interruption detail.'),
        name: EN.AUTH_LOGIN_ABORTED,
        code: 3208,
      },
      callerTimeout: {
        lookup: false,
        source: 'caller',
        reason: new DOMException('Private interruption detail.', 'TimeoutError'),
        name: EN.AUTH_LOGIN_ABORTED,
        code: 3208,
      },
      deadline: {
        lookup: false,
        source: 'deadline',
        reason: new DOMException('Private deadline detail.', 'TimeoutError'),
        name: EN.AUTH_TOKEN_TIMEOUT,
        code: 3225,
      },
      lookupCaller: {
        lookup: true,
        source: 'caller',
        reason: new Error('Private interruption detail.'),
        name: EN.AUTH_LOGIN_ABORTED,
        code: 3208,
      },
      lookupDeadline: {
        lookup: true,
        source: 'deadline',
        reason: new DOMException('Private deadline detail.', 'TimeoutError'),
        name: EN.AUTH_TOKEN_TIMEOUT,
        code: 3225,
      },
    }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const deadline = new AbortController()
    using timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    const send = vi.fn<typeof fetch>()
    if (data.lookup) {
      send.mockResolvedValueOnce(Response.json(tokens))
    }
    send.mockImplementationOnce((_url, options) => {
      const controller = data.source === 'caller' ? caller : deadline
      controller.abort(data.reason)
      return Promise.resolve().then(() => {
        options?.signal?.throwIfAborted()
        return Response.json(tokens)
      })
    })
    const request = await prepare(send, caller.signal)
    expect(timeout).not.toHaveBeenCalled()
    expectExchangeFailure(await exchangeGoogleLoginCode(request, code), data.name, data.code)
    const urls = data.lookup ? [tokenUrl, infoUrl] : [tokenUrl]
    expect(timeout.mock.calls).toStrictEqual(urls.map(() => [10_000]))
    expect(send.mock.calls.map(([url]) => url)).toStrictEqual(urls)
  })

  it(caseTitle(cases.beforeExchange), async () => {
    const caller = new AbortController()
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(tokens))
    const request = await prepare(send, caller.signal)
    using getToken = vi.spyOn(request.client, 'getToken')
    caller.abort(new Error('Private interruption detail.'))
    expectExchangeFailure(await exchangeGoogleLoginCode(request, code), EN.AUTH_LOGIN_ABORTED, 3208)
    expect(getToken).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.afterResponse), async () => {
    const caller = new AbortController()
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(tokens))
    const request = await prepare(send, caller.signal)
    request.client.once('tokens', () => caller.abort(new Error('Private interruption detail.')))
    expectExchangeFailure(await exchangeGoogleLoginCode(request, code), EN.AUTH_LOGIN_ABORTED, 3208)
    expect(send).toHaveBeenCalledOnce()
  })
})
