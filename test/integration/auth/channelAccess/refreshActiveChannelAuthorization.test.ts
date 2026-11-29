import type { OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { refreshActiveChannelAuthorization } from '#src/auth/channelAccess/refreshActiveChannelAuthorization'
import { saveActiveChannel } from '#src/auth/channelSelection/saveActiveChannel'
import { beginChannelRevocation } from '#src/auth/logout/beginChannelRevocation'
import type { ReadAuthStoreRecord, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { YOUTUBE_FORCE_SSL_SCOPE, YOUTUBE_READONLY_SCOPE } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { refreshActiveChannelAuthorizationSuite } from '#test/cases/integration/auth/channelAccess/refreshActiveChannelAuthorization'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = refreshActiveChannelAuthorizationSuite.cases
const first = { channelId: 'channel-a', displayName: null, refreshToken: 'token-a' }
const other = { channelId: 'channel-b', displayName: 'Second', refreshToken: 'token-b' }
const ready = {
  version: 1,
  status: 'ready',
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  activeChannelId: first.channelId,
  channels: [first, other],
} satisfies AuthStoreState
const expected = {
  channelId: first.channelId,
  refreshToken: first.refreshToken,
  clientConfig: ready.clientConfig,
}
const response = { token_type: 'Bearer', access_token: 'new-access', scope: YOUTUBE_READONLY_SCOPE }
const replacement = 'replacement-token'
const rotated = { ...first, refreshToken: replacement }
const send = vi.hoisted(() => vi.fn<typeof fetch>())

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
 * Create a promise whose success is controlled by the test.
 *
 * @typeParam T - Value delivered on resolution.
 * @returns The pending promise and its resolver.
 */
const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}

/**
 * Create an in-memory store that serializes refresh operations.
 *
 * @param initial - Initial record, defaulting to the ready registration. Pass `null` for an empty store.
 * @returns Read, write and lock mocks and a reader for the latest decoded state.
 */
const createStore = (initial: AuthStoreState | null = ready) => {
  let text: string | null = initial === null ? null : JSON.stringify(initial)
  const read = vi.fn<ReadAuthStoreRecord>(() => Promise.resolve(success(text)))
  const write = vi.fn<WriteAuthStoreRecord>((updated) => {
    text = updated
    return Promise.resolve(success(undefined))
  })
  // Serialize operations on the same store and start the next operation even if its predecessor throws.
  let tail = Promise.resolve()
  const lock = mockAuthStoreWriteLock((operation) => {
    const result = tail.then(() => operation(read, write))
    tail = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  })
  return { read, write, lock, state: (): unknown => (text === null ? null : JSON.parse(text)) }
}

beforeEach(() => {
  send.mockReset()
})

describe('refreshActiveChannelAuthorization', () => {
  it.each(
    caseRows(cases.noRotation, {
      omitted: { reply: {}, access: 'readOnly' },
      unchanged: { reply: { refresh_token: first.refreshToken }, access: 'readOnly' },
      writeAccess: {
        reply: { refresh_token: first.refreshToken, scope: YOUTUBE_FORCE_SSL_SCOPE },
        access: 'readWrite',
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore()
    send.mockResolvedValueOnce(Response.json({ ...response, ...data.reply }))

    expect(
      await refreshActiveChannelAuthorization(store.lock, expected, new AbortController().signal),
    ).toStrictEqual(
      success({
        authorization: expected,
        accessToken: response.access_token,
        access: data.access,
        expiresAt: null,
      }),
    )
    expect(store.lock).toHaveBeenCalledTimes(1)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.rotate), async () => {
    const latestOther = { ...other, displayName: 'Renamed', refreshToken: 'new-other-token' }
    const latest = { ...ready, channels: [latestOther, first] }
    const store = createStore(latest)
    send.mockResolvedValueOnce(
      Response.json({ ...response, refresh_token: replacement, expires_in: 600 }),
    )
    const before = Date.now()
    const result = await refreshActiveChannelAuthorization(
      store.lock,
      expected,
      new AbortController().signal,
    )
    if (!result.ok) {
      throw result.error
    }

    expect(result.data.authorization).toStrictEqual({ ...expected, refreshToken: replacement })
    expect(result.data.accessToken).toBe(response.access_token)
    expect(result.data.access).toBe('readOnly')
    expect(result.data.expiresAt).toBeGreaterThanOrEqual(before + 600_000)
    expect(result.data.expiresAt).toBeLessThanOrEqual(Date.now() + 600_000)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(store.state()).toStrictEqual({ ...latest, channels: [latestOther, rotated] })
  })

  it.each(
    caseRows(cases.changedGrant, {
      token: { ...ready, channels: [rotated, other] },
      clientId: { ...ready, clientConfig: { ...ready.clientConfig, clientId: 'other-client' } },
      clientSecret: {
        ...ready,
        clientConfig: { ...ready.clientConfig, clientSecret: 'other-secret' },
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data)
    const result = await refreshActiveChannelAuthorization(
      store.lock,
      expected,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_REGISTRATION_CHANGED, 3210)
    expect(send).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.noRegistration, {
      missing: { state: null, loginCommand: 'auth login --client-file <path>' },
      empty: {
        state: { ...ready, channels: [], activeChannelId: null },
        loginCommand: 'auth login',
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.state)
    const result = await refreshActiveChannelAuthorization(
      store.lock,
      expected,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_CONNECTION_REQUIRED, 3201, {
      loginCommand: data.loginCommand,
    })
    expect(send).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.collision), async () => {
    const store = createStore()
    send.mockResolvedValueOnce(Response.json({ ...response, refresh_token: other.refreshToken }))
    const result = await refreshActiveChannelAuthorization(
      store.lock,
      expected,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_CHANNEL_TOKEN_MISMATCH, 3211)
    expect(store.write).not.toHaveBeenCalled()
    expect(store.state()).toStrictEqual(ready)
  })

  it.each(caseRows(cases.storeFailure, { lock: 'lock', read: 'read', write: 'write' } as const))(
    '$name',
    async ({ data }) => {
      const store = createStore()
      const problem = failure(data === 'read' ? EN.AUTH_STORE_LOCKED : EN.AUTH_STORE_UNAVAILABLE)
      store[data].mockResolvedValueOnce(problem)
      send.mockResolvedValueOnce(Response.json({ ...response, refresh_token: replacement }))
      const result = await refreshActiveChannelAuthorization(
        store.lock,
        expected,
        new AbortController().signal,
      )
      expect(result).toBe(problem)
      expect(store.read).toHaveBeenCalledTimes(data === 'lock' ? 0 : 1)
      expect(send).toHaveBeenCalledTimes(data === 'write' ? 1 : 0)
      expect(store.state()).toStrictEqual(ready)
    },
  )

  it(caseTitle(cases.rejectedToken), async () => {
    const store = createStore()
    send.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    const result = await refreshActiveChannelAuthorization(
      store.lock,
      expected,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_STORED_TOKEN_REJECTED, 3202)
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.scopeLookupFailed), async () => {
    const store = createStore()
    send.mockResolvedValueOnce(
      Response.json({ token_type: 'Bearer', access_token: 'fresh', refresh_token: replacement }),
    )
    let stateAtLookup: unknown
    send.mockImplementationOnce(() => {
      stateAtLookup = store.state()
      return Promise.resolve(Response.json({}, { status: 503 }))
    })
    const result = await refreshActiveChannelAuthorization(
      store.lock,
      expected,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_TOKEN_REFRESH_FAILED, 3224)
    expect(stateAtLookup).toStrictEqual({ ...ready, channels: [rotated, other] })
    expect(send).toHaveBeenCalledTimes(2)
    expect(store.write).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.refreshFirst, {
      refresh: 'refresh',
      select: 'select',
      revoke: 'revoke',
    } as const),
  )('$name', async ({ data }) => {
    const store = createStore()
    const started = deferred<void>()
    const reply = deferred<Response>()
    send.mockImplementationOnce(() => {
      started.resolve()
      return reply.promise
    })
    const signal = new AbortController().signal
    /**
     * Repeat the refresh against this test's store and authorization.
     *
     * @returns The refreshed token or a failure result.
     * @throws The signal's abort reason if canceled.
     */
    const refresh = () => refreshActiveChannelAuthorization(store.lock, expected, signal)
    const firstRequest = refresh()
    await started.promise
    const queued =
      data === 'refresh'
        ? refresh()
        : data === 'select'
          ? saveActiveChannel(store.lock, other.channelId, signal)
          : beginChannelRevocation(store.lock)
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(store.write).not.toHaveBeenCalled()
    reply.resolve(Response.json({ ...response, refresh_token: replacement }))

    const [firstResult, queuedResult] = await Promise.all([firstRequest, queued])
    expect(firstResult).toStrictEqual(
      success({
        authorization: { ...expected, refreshToken: replacement },
        accessToken: response.access_token,
        access: 'readOnly',
        expiresAt: null,
      }),
    )
    expect(store.read).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(1)
    if (data === 'refresh') {
      expectAuthFailure(queuedResult, EN.AUTH_REGISTRATION_CHANGED, 3210)
      expect(store.state()).toStrictEqual({ ...ready, channels: [rotated, other] })
    } else if (data === 'select') {
      expect(queuedResult).toStrictEqual(success(undefined))
      expect(store.state()).toStrictEqual({
        ...ready,
        channels: [rotated, other],
        activeChannelId: other.channelId,
      })
    } else {
      expect(queuedResult).toStrictEqual(success(undefined))
      expect(store.state()).toStrictEqual({
        version: 1,
        status: 'revoking',
        clientConfig: ready.clientConfig,
        activeChannelId: null,
        pendingRefreshTokens: [replacement, other.refreshToken],
      })
    }
  })

  it.each(
    caseRows(cases.refreshLast, {
      select: { operation: 'select', name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
      revoke: { operation: 'revoke', name: EN.AUTH_REVOCATION_IN_PROGRESS, code: 3209 },
    }),
  )('$name', async ({ data }) => {
    const store = createStore()
    const signal = new AbortController().signal
    const change =
      data.operation === 'select'
        ? saveActiveChannel(store.lock, other.channelId, signal)
        : beginChannelRevocation(store.lock)
    const [changed, refreshed] = await Promise.all([
      change,
      refreshActiveChannelAuthorization(store.lock, expected, signal),
    ])
    expect(changed).toStrictEqual(success(undefined))
    expectAuthFailure(refreshed, data.name, data.code)
    expect(store.read).toHaveBeenCalledTimes(2)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.abort, {
      beforeLock: 'beforeLock',
      afterWait: 'afterWait',
      duringRead: 'duringRead',
      afterRelease: 'afterRelease',
    } as const),
  )('$name', async ({ data }) => {
    const store = createStore()
    const controller = new AbortController()
    const reason = new Error('private interruption')
    /**
     * Abort the in-flight request with the test's reason.
     *
     * @returns No value.
     */
    const abort = () => controller.abort(reason)
    if (data === 'beforeLock') {
      abort()
    } else if (data === 'duringRead') {
      store.read.mockImplementationOnce(() => {
        abort()
        return Promise.resolve(success(JSON.stringify(ready)))
      })
    } else {
      store.lock.mockImplementationOnce(async (operation) => {
        if (data === 'afterWait') {
          abort()
        }
        const result = await operation(store.read, store.write)
        if (data === 'afterRelease') {
          abort()
        }
        return result
      })
    }
    send.mockResolvedValueOnce(Response.json({ ...response, refresh_token: replacement }))
    await expect(
      refreshActiveChannelAuthorization(store.lock, expected, controller.signal),
    ).rejects.toBe(reason)
    expect(store.lock).toHaveBeenCalledTimes(data === 'beforeLock' ? 0 : 1)
    expect(store.read).toHaveBeenCalledTimes(
      data === 'duringRead' || data === 'afterRelease' ? 1 : 0,
    )
    expect(send).toHaveBeenCalledTimes(data === 'afterRelease' ? 1 : 0)
    expect(store.write).toHaveBeenCalledTimes(data === 'afterRelease' ? 1 : 0)
  })
})
