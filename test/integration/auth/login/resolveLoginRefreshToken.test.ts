import { AuthClient, type OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resolveLoginRefreshToken } from '#src/auth/login/resolveLoginRefreshToken'
import type { ReadAuthStoreRecord, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { AppError, ERROR_NAMES as EN, type ErrorName } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveLoginRefreshTokenSuite } from '#test/cases/integration/auth/login/resolveLoginRefreshToken'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = resolveLoginRefreshTokenSuite.cases
const scope = 'https://www.googleapis.com/auth/youtube.force-ssl'
const readOnlyScope = 'https://www.googleapis.com/auth/youtube.readonly'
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
const readOnly = { ...tokens, scope: readOnlyScope }
const channel = { items: [{ id: target.channelId, snippet: { title: 'Renamed' } }] }
const replacement = 'replacement'
const rotated = { ...ready, channels: [first, { ...target, refreshToken: replacement }] }
const verified = success({
  initialState: ready,
  refreshToken: { source: 'verified-existing', value: target.refreshToken },
})
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// Use SDK clients and events and stub only each client's HTTP transport.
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
 * Track the record returned by the locked reader and updated by the writer.
 *
 * @param current - Registration found when the lock is acquired.
 * @returns The lock, read and write spies and a reader for the saved record.
 */
const createStore = (current: AuthStoreState | null) => {
  let stored = current
  const read = vi.fn<ReadAuthStoreRecord>(() =>
    Promise.resolve(success(stored === null ? null : JSON.stringify(stored))),
  )
  const write = vi.fn<WriteAuthStoreRecord>((text) => {
    stored = JSON.parse(text) as AuthStoreState
    return Promise.resolve(success(undefined))
  })
  const lock = mockAuthStoreWriteLock((operation) => operation(read, write))
  return { read, write, lock, saved: () => stored }
}

let store: ReturnType<typeof createStore>

beforeEach(() => {
  store = createStore(ready)
  send.mockReset()
})

/**
 * Resolve login authorization using the registered channel's stored refresh token.
 *
 * @param signal - Login cancellation signal. Defaults to a fresh signal.
 * @returns The verified token and registration expected at the final save, or a verification failure.
 */
const checkStored = (signal = new AbortController().signal) =>
  resolveLoginRefreshToken(store.lock, ready, target.channelId, null, signal)

/**
 * Assert a refresh failure and its public diagnostics.
 *
 * @param result - Login refresh outcome under test.
 * @param expected - Expected name, numeric code and optional diagnostic fields.
 * @returns No value.
 * @throws If the result succeeds or its error fields differ from the expectation.
 */
const expectRefreshFailure = (
  result: Result<unknown>,
  expected: { name: ErrorName; code: number; params?: Readonly<Record<string, number>> },
) => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(expected.name)
  expect(error.code).toBe(expected.code)
  expect(error.params).toStrictEqual(expected.params ?? {})
  expect(error).not.toHaveProperty('cause')
}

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

describe('resolveLoginRefreshToken', () => {
  it.each(
    caseRows(cases.early, {
      issued: {
        state: null,
        id: target.channelId,
        token: 'issued',
        aborted: false,
        result: success({
          initialState: null,
          refreshToken: { source: 'issued', value: 'issued' },
        }),
      },
      missingStore: {
        state: null,
        id: target.channelId,
        token: null,
        aborted: false,
        error: { name: EN.AUTH_REFRESH_TOKEN_REQUIRED, code: 3228 },
      },
      unregistered: {
        state: ready,
        id: 'missing-channel',
        token: null,
        aborted: false,
        error: { name: EN.AUTH_REFRESH_TOKEN_REQUIRED, code: 3228 },
      },
      revoking: {
        state: revoking,
        id: target.channelId,
        token: 'issued',
        aborted: false,
        error: { name: EN.AUTH_REVOCATION_IN_PROGRESS, code: 3209 },
      },
      aborted: {
        state: ready,
        id: target.channelId,
        token: 'issued',
        aborted: true,
        error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      },
    }),
  )('$name', async ({ data }) => {
    const signal = data.aborted ? AbortSignal.abort() : new AbortController().signal
    const result = await resolveLoginRefreshToken(
      store.lock,
      data.state,
      data.id,
      data.token,
      signal,
    )
    if ('error' in data) {
      expectRefreshFailure(result, data.error)
    } else {
      expect(result).toStrictEqual(data.result)
    }
    expect(send).not.toHaveBeenCalled()
    expect(store.lock).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.lockedRegistration, {
      missing: { state: null, name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
      revoking: { state: revoking, name: EN.AUTH_REVOCATION_IN_PROGRESS, code: 3209 },
      client: {
        state: { ...ready, clientConfig: { ...clientConfig, clientSecret: 'changed' } },
        name: EN.AUTH_REGISTRATION_CHANGED,
        code: 3210,
      },
      target: { state: rotated, name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
      other: {
        state: { ...ready, channels: [{ ...first, refreshToken: 'another' }, target] },
        name: EN.AUTH_REGISTRATION_CHANGED,
        code: 3210,
      },
    }),
  )('$name', async ({ data }) => {
    store = createStore(data.state)
    expectRefreshFailure(await checkStored(), data)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.state)
  })

  it.each(caseRows(cases.storeFailure, { lock: 'lock', read: 'read', write: 'write' } as const))(
    '$name',
    async ({ data }) => {
      const problem = failure(data === 'read' ? EN.AUTH_STORE_LOCKED : EN.AUTH_STORE_UNAVAILABLE)
      store[data].mockResolvedValueOnce(problem)
      respond([{ ...readOnly, refresh_token: replacement }, channel])
      expect(await checkStored()).toBe(problem)
      expect(send).toHaveBeenCalledTimes(data === 'write' ? 2 : 0)
      expect(store.read).toHaveBeenCalledTimes(data === 'lock' ? 0 : 1)
      expect(store.write).toHaveBeenCalledTimes(data === 'write' ? 1 : 0)
      expect(store.saved()).toStrictEqual(ready)
    },
  )

  it.each(
    caseRows(cases.verified, {
      existing: {
        bodies: [scoped, channel],
        urls: [refreshUrl, channelUrl],
        result: verified,
        writes: 0,
      },
      unchanged: {
        bodies: [{ ...scoped, refresh_token: target.refreshToken }, channel],
        urls: [refreshUrl, channelUrl],
        result: verified,
        writes: 0,
      },
      rotated: {
        bodies: [{ ...scoped, refresh_token: 'replacement' }, channel],
        urls: [refreshUrl, channelUrl],
        result: success({
          initialState: rotated,
          refreshToken: { source: 'verified-existing', value: replacement },
        }),
        writes: 1,
      },
      omittedScope: {
        bodies: [tokens, { scope: 'email ' + scope, expires_in: 600 }, channel],
        urls: [refreshUrl, infoUrl, channelUrl],
        result: verified,
        writes: 0,
      },
    }),
  )('$name', async ({ data }) => {
    using log = vi.spyOn(AuthClient.log, 'info')
    respond(data.bodies)
    expect(await checkStored()).toStrictEqual(data.result)
    expect(store.lock).toHaveBeenCalledTimes(1)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledTimes(data.writes)
    expect(store.saved()).toStrictEqual(data.result.data.initialState)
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
    caseRows(cases.readOnly, {
      existing: {
        responses: [readOnly, channel],
        urls: [refreshUrl, channelUrl],
        writes: 0,
        expectedState: ready,
      },
      rotated: {
        responses: [{ ...readOnly, refresh_token: replacement }, channel],
        urls: [refreshUrl, channelUrl],
        writes: 1,
        expectedState: rotated,
      },
      omittedScope: {
        responses: [
          { ...tokens, refresh_token: replacement },
          { scope: readOnlyScope, expires_in: 600 },
          channel,
        ],
        urls: [refreshUrl, infoUrl, channelUrl],
        writes: 1,
        expectedState: rotated,
      },
    }),
  )('$name', async ({ data }) => {
    respond(data.responses)
    expectRefreshFailure(await checkStored(), { name: EN.AUTH_WRITE_SCOPE_NOT_GRANTED, code: 3233 })
    const urls = send.mock.calls.map(
      ([input]) => new URL(input instanceof Request ? input.url : input),
    )
    expect(urls.map((url) => url.origin + url.pathname)).toStrictEqual(data.urls)
    expect(urls.at(-1)?.searchParams.get('mine')).toBe('true')
    expect(store.write).toHaveBeenCalledTimes(data.writes)
    if (data.writes > 0) {
      expect(store.write.mock.invocationCallOrder[0]).toBeGreaterThan(
        send.mock.invocationCallOrder.at(-1)!,
      )
    }
    expect(store.saved()).toStrictEqual(data.expectedState)
  })

  it(caseTitle(cases.cancelledReadOnlyRotation), async () => {
    const caller = new AbortController()
    respond([{ ...readOnly, refresh_token: replacement }])
    send.mockImplementationOnce((_input, options) => {
      caller.abort()
      options?.signal?.throwIfAborted()
      expect(store.write).not.toHaveBeenCalled()
      return Promise.resolve(Response.json(channel))
    })

    expectRefreshFailure(await checkStored(caller.signal), {
      name: EN.AUTH_LOGIN_ABORTED,
      code: 3208,
    })
    expect(send).toHaveBeenCalledTimes(2)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(store.saved()).toStrictEqual(rotated)
  })

  it.each(
    caseRows(cases.invalidResponse, {
      token: {
        bodies: [{ ...scoped, access_token: 'invalid token' }],
        error: { name: EN.AUTH_TOKEN_RESPONSE_INVALID, code: 3226 },
      },
      expired: {
        bodies: [{ ...scoped, expires_in: -1 }],
        error: { name: EN.AUTH_TOKEN_RESPONSE_INVALID, code: 3226 },
      },
      scope: {
        bodies: [{ ...tokens, scope: 'email' }],
        error: { name: EN.AUTH_SCOPE_NOT_GRANTED, code: 3227 },
      },
      infoScope: {
        bodies: [tokens, { scope: 'email' }],
        error: { name: EN.AUTH_SCOPE_NOT_GRANTED, code: 3227 },
      },
      otherChannel: {
        bodies: [
          { ...readOnly, refresh_token: replacement },
          { items: [{ id: first.channelId, snippet: { title: target.displayName } }] },
        ],
        error: { name: EN.AUTH_CHANNEL_TOKEN_MISMATCH, code: 3211 },
      },
      collision: {
        bodies: [{ ...readOnly, refresh_token: first.refreshToken }, channel],
        error: { name: EN.AUTH_CHANNEL_TOKEN_MISMATCH, code: 3211 },
      },
      ambiguousChannel: {
        bodies: [scoped, { items: [{ id: first.channelId }, { id: target.channelId }] }],
        error: { name: EN.AUTH_CHANNEL_UNCONFIRMED, code: 3205 },
      },
    }),
  )('$name', async ({ data }) => {
    respond(data.bodies)
    expectRefreshFailure(await checkStored(), data.error)
    expect(send).toHaveBeenCalledTimes(data.bodies.length)
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(ready)
  })

  it.each(
    caseRows(cases.transport, {
      rejected: {
        prior: [],
        status: 400,
        body: { error: 'invalid_grant' },
        error: { name: EN.AUTH_STORED_TOKEN_REJECTED, code: 3202 },
      },
      unavailable: {
        prior: [],
        status: 503,
        body: { error: 'invalid_grant' },
        error: { name: EN.AUTH_TOKEN_REFRESH_FAILED, code: 3224 },
      },
      infoFailed: {
        prior: [tokens],
        status: 400,
        body: { error: 'invalid_grant' },
        error: { name: EN.AUTH_TOKEN_REFRESH_FAILED, code: 3224 },
      },
      channelDenied: {
        prior: [scoped],
        status: 403,
        body: { error: { message: 'private diagnostic', errors: [{ reason: 'forbidden' }] } },
        error: { name: EN.AUTH_CHANNEL_ACCESS_DENIED, code: 3229, params: { httpStatus: 403 } },
      },
    }),
  )('$name', async ({ data }) => {
    using log = vi.spyOn(AuthClient.log, 'error')
    respond(data.prior)
    send.mockResolvedValueOnce(Response.json(data.body, { status: data.status }))
    expectRefreshFailure(await checkStored(), data.error)
    expect(send).toHaveBeenCalledTimes(data.prior.length + 1)
    expect(log).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.abortBeforeRefresh, { lock: 'lock', read: 'read' } as const))(
    '$name',
    async ({ data }) => {
      const caller = new AbortController()
      if (data === 'lock') {
        store.lock.mockImplementationOnce((operation) => {
          caller.abort()
          return operation(store.read, store.write)
        })
      } else {
        store.read.mockImplementationOnce(() => {
          caller.abort()
          return Promise.resolve(success(JSON.stringify(ready)))
        })
      }
      expectRefreshFailure(await checkStored(caller.signal), {
        name: EN.AUTH_LOGIN_ABORTED,
        code: 3208,
      })
      expect(store.read).toHaveBeenCalledTimes(data === 'lock' ? 0 : 1)
      expect(send).not.toHaveBeenCalled()
      expect(store.write).not.toHaveBeenCalled()
    },
  )

  it.each(
    caseRows(cases.stopped, {
      refreshAbort: {
        body: scoped,
        prior: [],
        callerAborts: true,
        error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      },
      infoAbort: {
        body: { scope, expires_in: 600 },
        prior: [tokens],
        callerAborts: true,
        error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      },
      channelAbort: {
        prior: [scoped],
        callerAborts: true,
        error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      },
      refreshTimeout: {
        prior: [],
        callerAborts: false,
        error: { name: EN.AUTH_TOKEN_TIMEOUT, code: 3225 },
      },
      infoTimeout: {
        prior: [tokens],
        callerAborts: false,
        error: { name: EN.AUTH_TOKEN_TIMEOUT, code: 3225 },
      },
      channelTimeout: {
        prior: [scoped],
        callerAborts: false,
        error: { name: EN.YOUTUBE_TIMEOUT, code: 3001, params: { timeoutMs: 10_000 } },
      },
    }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const deadline = new AbortController()
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    respond(data.prior)
    send.mockImplementationOnce((_url, options) => {
      if (data.callerAborts) {
        caller.abort(new Error('private interruption'))
      } else {
        deadline.abort(new DOMException('private deadline', 'TimeoutError'))
      }
      options?.signal?.throwIfAborted()
      return Promise.resolve(Response.json('body' in data ? data.body : channel))
    })
    expectRefreshFailure(await checkStored(caller.signal), data.error)
    expect(timer).toHaveBeenCalledWith(10_000)
    expect(send).toHaveBeenCalledTimes(data.prior.length + 1)
  })
})
