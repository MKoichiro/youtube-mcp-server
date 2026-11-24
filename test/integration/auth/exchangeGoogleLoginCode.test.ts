import { AuthClient } from 'google-auth-library'
import { describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { createGoogleLoginRequest } from '#src/auth/createGoogleLoginRequest'
import { exchangeGoogleLoginCode } from '#src/auth/exchangeGoogleLoginCode'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { exchangeGoogleLoginCodeSuite } from '#test/cases/integration/auth/exchangeGoogleLoginCode'

const cases = exchangeGoogleLoginCodeSuite.cases
const config = { clientId: 'example-client', clientSecret: 'example-secret' }
const redirectUri = 'http://127.0.0.1:49152/'
const code = 'example+code/with=symbols'
const tokens = {
  token_type: 'Bearer',
  access_token: 'example-access',
  refresh_token: 'example-refresh',
}

const prepare = async (fetchImplementation: typeof fetch, signal?: AbortSignal) => {
  const result = await createGoogleLoginRequest(config, redirectUri, 'example-state', signal)
  if (!result.ok) {
    throw new Error(result.error)
  }
  result.data.client.transporter.defaults.fetchImplementation = fetchImplementation
  return result.data
}

describe('exchangeGoogleLoginCode', () => {
  it(caseTitle(cases.exchange), async () => {
    using log = vi.spyOn(AuthClient.log, 'info')
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        ...tokens,
        scope: 'https://www.googleapis.com/auth/youtube.readonly',
      }),
    )
    const request = await prepare(send)
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(
      success({ accessToken: tokens.access_token, refreshToken: tokens.refresh_token }),
    )
    expect(send).toHaveBeenCalledOnce()
    const [url, options] = send.mock.calls[0]!
    expect(url).toStrictEqual(new URL('https://oauth2.googleapis.com/token'))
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

  it.each(
    caseRows(cases.tokenResponse, {
      invalid: { body: { token_type: 'Bearer' }, error: 'invalid-token-response' },
      scope: { body: { ...tokens, scope: 'email' }, error: 'login-scope-not-granted' },
    }),
  )('$name', async ({ data }) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(data.body))
    const request = await prepare(send)
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(failure(data.error))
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
      expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(
        failure('token-exchange-failed'),
      )
      expect(send).toHaveBeenCalledOnce()
      expect(infoLog).not.toHaveBeenCalled()
      expect(errorLog).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.connection), async () => {
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error('private transport diagnostic'))
    const request = await prepare(send)
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(
      failure('token-exchange-failed'),
    )
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.stopped, {
      caller: 'login-aborted',
      deadline: 'login-timeout',
    }),
  )('$name', async ({ data: error }) => {
    const caller = new AbortController()
    const deadline = new AbortController()
    using timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    const send = vi.fn<typeof fetch>((_url, options) => {
      if (error === 'login-timeout') {
        deadline.abort(new DOMException('Private deadline detail.', 'TimeoutError'))
      } else {
        caller.abort(new Error('Private interruption detail.'))
      }
      return Promise.resolve().then(() => {
        options?.signal?.throwIfAborted()
        return Response.json(tokens)
      })
    })
    const request = await prepare(send, caller.signal)
    expect(timeout).not.toHaveBeenCalled()
    expect(await exchangeGoogleLoginCode(request, code)).toStrictEqual(failure(error))
    expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(send).toHaveBeenCalledOnce()
  })
})
