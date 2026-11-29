import { setImmediate } from 'node:timers/promises'

import { AuthClient, type OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { refreshGoogleAccessToken } from '#src/auth/tokenRefresh/refreshGoogleAccessToken'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { refreshGoogleAccessTokenSuite } from '#test/cases/integration/auth/tokenRefresh/refreshGoogleAccessToken'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = refreshGoogleAccessTokenSuite.cases
const scope = 'https://www.googleapis.com/auth/youtube.readonly'
const writeScope = 'https://www.googleapis.com/auth/youtube.force-ssl'
const refreshUrl = 'https://oauth2.googleapis.com/token'
const infoUrl = 'https://oauth2.googleapis.com/tokeninfo'
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const storedToken = 'stored-refresh'
const tokens = { token_type: 'Bearer', access_token: 'renewed-access' }
const scoped = { ...tokens, scope }
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// Exercise SDK token conversion and events with only HTTP requests stubbed.
vi.mock('google-auth-library', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('google-auth-library')>()
  return {
    ...sdk,
    OAuth2Client: class extends sdk.OAuth2Client {
      /**
       * Configure the OAuth client to issue requests through the test's fetch mock.
       *
       * @param options - OAuth client options supplied by the application.
       */
      constructor(options: OAuth2ClientOptions) {
        super(options)
        this.transporter.defaults.fetchImplementation = send
      }
    },
  }
})

/**
 * Refresh the stored token with the fixture's client credentials.
 *
 * @param signal - Request cancellation signal. Defaults to a fresh signal.
 * @param save - Optional writer for a rotated token. Omit to exercise refresh without persistence.
 * @returns Refreshed credentials or a refresh, validation or save failure.
 * @throws The signal's abort reason if canceled.
 */
const refresh = (
  signal = new AbortController().signal,
  save?: (replacement: string) => Promise<Result<void>>,
) => refreshGoogleAccessToken(clientConfig, storedToken, signal, save)

/**
 * Queue successful JSON responses on the Google fetch mock.
 *
 * @param bodies - Response bodies in request order.
 * @returns No value.
 */
const respond = (bodies: readonly unknown[]) => {
  for (const body of bodies) {
    send.mockResolvedValueOnce(Response.json(body))
  }
}

beforeEach(() => {
  send.mockReset()
})

describe('refreshGoogleAccessToken', () => {
  it(caseTitle(cases.rotation), async () => {
    using log = vi.spyOn(AuthClient.log, 'info')
    respond([{ ...scoped, expires_in: 600, refresh_token: 'replacement' }])

    const before = Date.now()
    const result = await refresh()
    const after = Date.now()
    if (!result.ok) {
      throw result.error
    }
    expect(result.data.accessToken).toBe(tokens.access_token)
    expect(result.data.refreshToken).toBe('replacement')
    expect(result.data.access).toBe('readOnly')
    expect(result.data.expiresAt).toBeGreaterThanOrEqual(before + 600_000)
    expect(result.data.expiresAt).toBeLessThanOrEqual(after + 600_000)
    expect(send).toHaveBeenCalledTimes(1)
    const [input, options] = send.mock.calls[0]!
    expect(new URL(input instanceof Request ? input.url : input).href).toBe(refreshUrl)
    expect(options?.method).toBe('POST')
    expect(options?.redirect).toBe('error')
    if (!(options?.body instanceof URLSearchParams)) {
      throw new Error('Expected a URL-encoded refresh token request.')
    }
    expect(Object.fromEntries(options.body)).toStrictEqual({
      grant_type: 'refresh_token',
      refresh_token: storedToken,
      client_id: clientConfig.clientId,
      client_secret: clientConfig.clientSecret,
    })
    expect(log).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.noRotation, {
      explicit: { bodies: [scoped], urls: [refreshUrl], access: 'readOnly' },
      omitted: {
        bodies: [tokens, { scope: 'email ' + scope, expires_in: 600 }],
        urls: [refreshUrl, infoUrl],
        access: 'readOnly',
      },
      explicitWrite: {
        bodies: [{ ...tokens, scope: writeScope }],
        urls: [refreshUrl],
        access: 'readWrite',
      },
      omittedWrite: {
        bodies: [tokens, { scope: writeScope }],
        urls: [refreshUrl, infoUrl],
        access: 'readWrite',
      },
    }),
  )('$name', async ({ data: { bodies, urls, access } }) => {
    respond(bodies)
    expect(await refresh()).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: null,
        access,
        expiresAt: null,
      }),
    )
    expect(
      send.mock.calls.map(([input]) => new URL(input instanceof Request ? input.url : input).href),
    ).toStrictEqual(urls)
    for (const [, options] of send.mock.calls.slice(1)) {
      expect(new Headers(options?.headers).get('authorization')).toBe(
        'Bearer ' + tokens.access_token,
      )
      expect(options?.redirect).toBe('error')
    }
  })

  it.each(
    caseRows(cases.invalidResponse, {
      emptyAccess: { ...scoped, access_token: '' },
      zeroLifetime: { ...scoped, expires_in: 0 },
      pastExpiry: { ...scoped, expires_in: -1 },
      invalidLifetime: { ...scoped, expires_in: 'invalid' },
      nullBody: null,
      primitiveBody: 'invalid',
    }),
  )('$name', async ({ data }) => {
    respond([data])
    expectAuthFailure(await refresh(), EN.AUTH_TOKEN_RESPONSE_INVALID, 3226)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.deniedScope, {
      refreshResponse: [{ ...tokens, scope: 'email' }],
      tokenInfo: [tokens, { scope: 'email' }],
    }),
  )('$name', async ({ data }) => {
    respond(data)
    expectAuthFailure(await refresh(), EN.AUTH_SCOPE_NOT_GRANTED, 3227)
    expect(send).toHaveBeenCalledTimes(data.length)
  })

  it.each(
    caseRows(cases.httpFailure, {
      rejected: {
        prior: [],
        status: 400,
        reason: 'invalid_grant',
        name: EN.AUTH_STORED_TOKEN_REJECTED,
        code: 3202,
      },
      otherReason: {
        prior: [],
        status: 400,
        reason: 'invalid_client',
        name: EN.AUTH_TOKEN_REFRESH_FAILED,
        code: 3224,
      },
      unavailable: {
        prior: [],
        status: 503,
        reason: 'invalid_grant',
        name: EN.AUTH_TOKEN_REFRESH_FAILED,
        code: 3224,
      },
      infoRejected: {
        prior: [tokens],
        status: 400,
        reason: 'invalid_grant',
        name: EN.AUTH_TOKEN_REFRESH_FAILED,
        code: 3224,
      },
    }),
  )('$name', async ({ data }) => {
    using log = vi.spyOn(AuthClient.log, 'error')
    respond(data.prior)
    const diagnostic = 'private diagnostic'
    send.mockResolvedValueOnce(
      Response.json({ error: data.reason, error_description: diagnostic }, { status: data.status }),
    )
    const error = expectAuthFailure(await refresh(), data.name, data.code)
    expect(error.message).not.toContain(diagnostic)
    expect(log).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(data.prior.length + 1)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('private interruption')
    await expect(refresh(AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(send).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.aborted, { refreshRequest: [], tokenInfo: [tokens] }))(
    '$name',
    async ({ data }) => {
      const caller = new AbortController()
      const reason = new Error('private interruption')
      respond(data)
      send.mockImplementationOnce((_input, options) => {
        caller.abort(reason)
        options?.signal?.throwIfAborted()
        return Promise.resolve(Response.json({}))
      })
      await expect(refresh(caller.signal)).rejects.toBe(reason)
      expect(send).toHaveBeenCalledTimes(data.length + 1)
    },
  )

  it.each(caseRows(cases.timeout, { refreshRequest: [], tokenInfo: [tokens] }))(
    '$name',
    async ({ data }) => {
      const deadline = new AbortController()
      using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      respond(data)
      send.mockImplementationOnce((_input, options) => {
        deadline.abort(new DOMException('private deadline', 'TimeoutError'))
        options?.signal?.throwIfAborted()
        return Promise.resolve(Response.json({}))
      })
      expectAuthFailure(await refresh(), EN.AUTH_TOKEN_TIMEOUT, 3225)
      expect(timer).toHaveBeenCalledWith(10_000)
      expect(send).toHaveBeenCalledTimes(data.length + 1)
    },
  )

  it.each(caseRows(cases.skipSave, { omitted: undefined, unchanged: storedToken }))(
    '$name',
    async ({ data }) => {
      respond([{ ...scoped, refresh_token: data }])
      const save = vi.fn().mockResolvedValue(success(undefined))

      expect(await refresh(undefined, save)).toStrictEqual(
        success({
          accessToken: tokens.access_token,
          refreshToken: data ?? null,
          access: 'readOnly',
          expiresAt: null,
        }),
      )
      expect(save).not.toHaveBeenCalled()
      expect(send).toHaveBeenCalledTimes(1)
    },
  )

  it.each(
    caseRows(cases.rejectedBeforeSave, {
      malformed: {
        response: { ...scoped, access_token: '' },
        name: EN.AUTH_TOKEN_RESPONSE_INVALID,
        code: 3226,
      },
      denied: {
        response: { ...tokens, scope: 'email' },
        name: EN.AUTH_SCOPE_NOT_GRANTED,
        code: 3227,
      },
    }),
  )('$name', async ({ data }) => {
    respond([{ ...data.response, refresh_token: 'replacement' }])
    const save = vi.fn().mockResolvedValue(success(undefined))
    const result = await refresh(undefined, save)
    expectAuthFailure(result, data.name, data.code)
    expect(save).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.savedToken), async () => {
    respond([{ ...tokens, refresh_token: 'replacement' }, { scope }])
    const save = vi.fn().mockResolvedValue(success(undefined))

    expect(await refresh(undefined, save)).toStrictEqual(
      success({
        accessToken: tokens.access_token,
        refreshToken: 'replacement',
        access: 'readOnly',
        expiresAt: null,
      }),
    )
    expect(save).toHaveBeenCalledExactlyOnceWith('replacement')
    expect(send).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.saveBeforeLookup, {
      unavailable: {
        status: 503,
        body: {},
        name: EN.AUTH_TOKEN_REFRESH_FAILED,
        code: 3224,
      },
      denied: {
        status: 200,
        body: { scope: 'email' },
        name: EN.AUTH_SCOPE_NOT_GRANTED,
        code: 3227,
      },
    }),
  )('$name', async ({ data }) => {
    const events: string[] = []
    respond([{ ...tokens, refresh_token: 'replacement' }])
    const save = vi.fn(async () => {
      await setImmediate()
      events.push('saved')
      return success(undefined)
    })
    send.mockImplementationOnce(() => {
      events.push('lookup')
      return Promise.resolve(Response.json(data.body, { status: data.status }))
    })
    const result = await refresh(undefined, save)

    expectAuthFailure(result, data.name, data.code)
    expect(save).toHaveBeenCalledExactlyOnceWith('replacement')
    expect(events).toStrictEqual(['saved', 'lookup'])
    expect(send).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.saveBeforeExpiryCheck), async () => {
    respond([{ ...scoped, refresh_token: 'replacement', expires_in: -1 }])
    const save = vi.fn().mockResolvedValue(success(undefined))
    const result = await refresh(undefined, save)
    expectAuthFailure(result, EN.AUTH_TOKEN_RESPONSE_INVALID, 3226)
    expect(save).toHaveBeenCalledExactlyOnceWith('replacement')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.saveFailure), async () => {
    respond([{ ...tokens, refresh_token: 'replacement' }])
    const storeFailure = failure(EN.AUTH_STORE_LOCKED)
    const save = vi.fn().mockResolvedValue(storeFailure)
    const result = await refresh(undefined, save)
    expect(result).toBe(storeFailure)
    expect(save).toHaveBeenCalledExactlyOnceWith('replacement')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.saveThrows), async () => {
    respond([{ ...tokens, refresh_token: 'replacement' }])
    const save = vi.fn().mockRejectedValue(new Error('private store detail'))
    const result = await refresh(undefined, save)
    const error = expectAuthFailure(result, EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(error.message).not.toContain('private store detail')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.abortDuringRotation, {
      omitted: tokens,
      explicit: { ...tokens, scope: writeScope },
    }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const reason = new Error('private interruption')
    send.mockImplementationOnce((_input, options) => {
      caller.abort(reason)
      options?.signal?.throwIfAborted()
      return Promise.resolve(Response.json({ ...data, refresh_token: 'replacement' }))
    })
    let saved = false
    const save = vi.fn(async () => {
      await setImmediate()
      saved = true
      return success(undefined)
    })

    await expect(refresh(caller.signal, save)).rejects.toBe(reason)
    expect(save).toHaveBeenCalledExactlyOnceWith('replacement')
    expect(saved).toBe(true)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.abortLookupAfterSave), async () => {
    const caller = new AbortController()
    const reason = new Error('private interruption')
    respond([{ ...tokens, refresh_token: 'replacement' }])
    const save = vi.fn().mockResolvedValue(success(undefined))
    let lookupAborted = false
    send.mockImplementationOnce((_input, options) => {
      caller.abort(reason)
      lookupAborted = options?.signal?.aborted === true
      options?.signal?.throwIfAborted()
      return Promise.resolve(Response.json({ scope }))
    })

    await expect(refresh(caller.signal, save)).rejects.toBe(reason)
    expect(save).toHaveBeenCalledExactlyOnceWith('replacement')
    expect(lookupAborted).toBe(true)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.rotationDeadline), async () => {
    const deadline = new AbortController()
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    const save = vi.fn().mockResolvedValue(success(undefined))
    send.mockImplementationOnce((_input, options) => {
      deadline.abort(new DOMException('private deadline', 'TimeoutError'))
      options?.signal?.throwIfAborted()
      return Promise.resolve(Response.json({}))
    })

    const result = await refresh(undefined, save)
    expectAuthFailure(result, EN.AUTH_TOKEN_TIMEOUT, 3225)
    expect(timer).toHaveBeenCalledWith(10_000)
    expect(save).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(1)
  })
})
