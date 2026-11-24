import { AuthClient, type OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import type { AuthStoreState } from '#src/auth/authStoreState'
import { resolveLoginRefreshToken } from '#src/auth/resolveLoginRefreshToken'
import { caseRows } from '#test/cases/helpers'
import { resolveLoginRefreshTokenSuite } from '#test/cases/integration/auth/resolveLoginRefreshToken'

const cases = resolveLoginRefreshTokenSuite.cases
const scope = 'https://www.googleapis.com/auth/youtube.readonly'
const refreshUrl = 'https://oauth2.googleapis.com/token'
const infoUrl = 'https://oauth2.googleapis.com/tokeninfo'
const channelUrl = 'https://youtube.googleapis.com/youtube/v3/channels'
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const first = { channelId: 'channel-a', displayName: 'Example', refreshToken: 'stored-a' }
const target = { channelId: 'channel-b', displayName: 'Example', refreshToken: 'stored-b' }
const ready: AuthStoreState = {
  version: 1,
  status: 'ready',
  clientConfig,
  channels: [first, target],
  activeChannelId: first.channelId,
}
const revoking: AuthStoreState = {
  version: 1,
  status: 'revoking',
  clientConfig,
  activeChannelId: null,
  pendingRefreshTokens: [target.refreshToken],
}
const tokens = { token_type: 'Bearer', access_token: 'renewed-access' }
const scoped = { ...tokens, scope }
const channel = { items: [{ id: target.channelId, snippet: { title: 'Renamed' } }] }
const verified = success({ source: 'verified-existing', value: target.refreshToken })
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// 実際の SDK とそのイベントを通し，各クライアントの HTTP 送信だけを模擬する．
vi.mock('google-auth-library', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('google-auth-library')>()
  return {
    ...sdk,
    OAuth2Client: class extends sdk.OAuth2Client {
      constructor(options: OAuth2ClientOptions) {
        super(options)
        this.transporter.defaults.fetchImplementation = send
      }
    },
  }
})

beforeEach(() => {
  send.mockReset()
})

const checkStored = (signal = new AbortController().signal) =>
  resolveLoginRefreshToken(ready, target.channelId, null, signal)

const respond = (bodies: readonly unknown[]) => {
  for (const body of bodies) {
    send.mockResolvedValueOnce(Response.json(body))
  }
}

describe('resolveLoginRefreshToken', () => {
  it.each(
    caseRows(cases.early, {
      issued: {
        state: null,
        id: target.channelId,
        token: 'issued',
        aborted: false,
        result: success({ source: 'issued', value: 'issued' }),
      },
      missingStore: {
        state: null,
        id: target.channelId,
        token: null,
        aborted: false,
        result: failure('refresh-token-required'),
      },
      unregistered: {
        state: ready,
        id: 'missing-channel',
        token: null,
        aborted: false,
        result: failure('refresh-token-required'),
      },
      revoking: {
        state: revoking,
        id: target.channelId,
        token: 'issued',
        aborted: false,
        result: failure('revocation-in-progress'),
      },
      aborted: {
        state: ready,
        id: target.channelId,
        token: 'issued',
        aborted: true,
        result: failure('login-aborted'),
      },
    }),
  )('$name', async ({ data }) => {
    const signal = data.aborted ? AbortSignal.abort() : new AbortController().signal
    expect(await resolveLoginRefreshToken(data.state, data.id, data.token, signal)).toStrictEqual(
      data.result,
    )
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.verified, {
      existing: { bodies: [scoped, channel], urls: [refreshUrl, channelUrl], result: verified },
      rotated: {
        bodies: [{ ...scoped, refresh_token: 'replacement' }, channel],
        urls: [refreshUrl, channelUrl],
        result: success({ source: 'issued', value: 'replacement' }),
      },
      omittedScope: {
        bodies: [tokens, { scope: 'email ' + scope, expires_in: 600 }, channel],
        urls: [refreshUrl, infoUrl, channelUrl],
        result: verified,
      },
    }),
  )('$name', async ({ data }) => {
    using log = vi.spyOn(AuthClient.log, 'info')
    respond(data.bodies)
    expect(await checkStored()).toStrictEqual(data.result)
    const urls = send.mock.calls.map(
      ([input]) => new URL(input instanceof Request ? input.url : input),
    )
    expect(urls.map((url) => url.origin + url.pathname)).toStrictEqual(data.urls)
    expect(urls.at(-1)?.searchParams.get('mine')).toBe('true')
    const [, request] = send.mock.calls[0]!
    expect(request?.method).toBe('POST')
    if (!(request?.body instanceof URLSearchParams)) {
      throw new Error('Expected a URL-encoded refresh token request.')
    }
    expect(Object.fromEntries(request.body)).toStrictEqual({
      grant_type: 'refresh_token',
      refresh_token: target.refreshToken,
      client_id: clientConfig.clientId,
      client_secret: clientConfig.clientSecret,
    })
    for (const [, options] of send.mock.calls.slice(1)) {
      expect(new Headers(options?.headers).get('authorization')).toBe('Bearer renewed-access')
    }
    for (const [, options] of send.mock.calls) {
      expect(options?.redirect).toBe('error')
    }
    expect(log).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidResponse, {
      token: {
        bodies: [{ ...scoped, access_token: 'invalid token' }],
        error: 'invalid-token-response',
      },
      scope: { bodies: [{ ...tokens, scope: 'email' }], error: 'login-scope-not-granted' },
      infoScope: { bodies: [tokens, { scope: 'email' }], error: 'login-scope-not-granted' },
      otherChannel: {
        bodies: [
          { ...scoped, refresh_token: 'replacement' },
          { items: [{ id: first.channelId, snippet: { title: target.displayName } }] },
        ],
        error: 'channel-token-mismatch',
      },
      ambiguousChannel: {
        bodies: [scoped, { items: [{ id: first.channelId }, { id: target.channelId }] }],
        error: 'login-channel-unconfirmed',
      },
    }),
  )('$name', async ({ data }) => {
    respond(data.bodies)
    expect(await checkStored()).toStrictEqual(failure(data.error))
    expect(send).toHaveBeenCalledTimes(data.bodies.length)
  })

  it.each(
    caseRows(cases.transport, {
      rejected: {
        prior: [],
        status: 400,
        body: { error: 'invalid_grant' },
        error: 'stored-token-rejected',
      },
      unavailable: {
        prior: [],
        status: 503,
        body: { error: 'invalid_grant' },
        error: 'token-refresh-failed',
      },
      infoFailed: {
        prior: [tokens],
        status: 400,
        body: { error: 'invalid_grant' },
        error: 'token-refresh-failed',
      },
      channelDenied: {
        prior: [scoped],
        status: 403,
        body: { error: { message: 'private diagnostic', errors: [{ reason: 'forbidden' }] } },
        error: 'channel-access-denied',
      },
    }),
  )('$name', async ({ data }) => {
    using log = vi.spyOn(AuthClient.log, 'error')
    respond(data.prior)
    send.mockResolvedValueOnce(Response.json(data.body, { status: data.status }))
    expect(await checkStored()).toStrictEqual(failure(data.error))
    expect(send).toHaveBeenCalledTimes(data.prior.length + 1)
    expect(log).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.stopped, {
      refreshAbort: { prior: [], error: 'login-aborted' },
      infoAbort: { prior: [tokens], error: 'login-aborted' },
      channelAbort: { prior: [scoped], error: 'login-aborted' },
      refreshTimeout: { prior: [], error: 'login-timeout' },
      infoTimeout: { prior: [tokens], error: 'login-timeout' },
      channelTimeout: { prior: [scoped], error: 'login-timeout' },
    }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const deadline = new AbortController()
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    respond(data.prior)
    send.mockImplementationOnce((_url, options) => {
      if (data.error === 'login-timeout') {
        deadline.abort(new DOMException('private deadline', 'TimeoutError'))
      } else {
        caller.abort(new Error('private interruption'))
      }
      options?.signal?.throwIfAborted()
      return Promise.resolve(Response.json(channel))
    })
    expect(await checkStored(caller.signal)).toStrictEqual(failure(data.error))
    expect(timer).toHaveBeenCalledWith(10_000)
    expect(send).toHaveBeenCalledTimes(data.prior.length + 1)
  })
})
