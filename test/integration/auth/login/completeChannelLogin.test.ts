import { createHash } from 'node:crypto'

import type { OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { completeChannelLogin } from '#src/auth/login/completeChannelLogin'
import { createGoogleLoginRequest } from '#src/auth/login/createGoogleLoginRequest'
import * as loginChannel from '#src/auth/login/fetchLoginChannel'
import * as loginRegistration from '#src/auth/login/saveLoginChannel'
import type { WithAuthStoreWriteLock, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { YOUTUBE_FORCE_SSL_SCOPE, YOUTUBE_READONLY_SCOPE } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { completeChannelLoginSuite } from '#test/cases/integration/auth/login/completeChannelLogin'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = completeChannelLoginSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const redirectUri = 'http://127.0.0.1:34567/'
const code = 'example+code/with=symbols'
const first = { channelId: 'channel-a', displayName: 'First', refreshToken: 'stored-a' }
const target = { channelId: 'channel-b', displayName: 'Previous name', refreshToken: 'stored-b' }
const incoming = { channelId: 'channel-c', displayName: 'New channel', refreshToken: 'issued-c' }
type Ready = Extract<AuthStoreState, { status: 'ready' }>
const ready: Ready = {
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
  pendingRefreshTokens: [first.refreshToken],
  activeChannelId: null,
}
const tokens = {
  token_type: 'Bearer',
  access_token: 'access-from-code',
  scope: YOUTUBE_FORCE_SSL_SCOPE,
}
const issued = { ...tokens, refresh_token: incoming.refreshToken }
const channel = { items: [{ id: incoming.channelId, snippet: { title: incoming.displayName } }] }
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// Use an SDK-generated consent URL and client and replace only outbound Google HTTP requests.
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

beforeEach(() => {
  send.mockReset()
})

/**
 * Prepare a Google login request for the fixture client.
 *
 * @param signal - Cancellation signal for this login.
 * @returns The prepared client, verifier and consent URL.
 * @throws The application error when request creation fails.
 */
const prepare = async (signal: AbortSignal) => {
  const prepared = await createGoogleLoginRequest(
    clientConfig,
    redirectUri,
    'example-state',
    signal,
  )
  if (!prepared.ok) {
    throw prepared.error
  }
  return prepared.data
}

/**
 * Create the in-memory store used to finish login.
 *
 * @param current - State seen under the lock, or `null` before registration.
 * @param onLock - Optional hook called just before the locked operation.
 * @returns The lock, read and write spies and a reader for the saved state.
 */
const createStore = (current: AuthStoreState | null, onLock?: () => void) => {
  let state = current
  const read = vi.fn(() => Promise.resolve(success(state === null ? null : JSON.stringify(state))))
  const write = vi.fn<WriteAuthStoreRecord>((value) => {
    state = JSON.parse(value) as AuthStoreState
    return Promise.resolve(success(undefined))
  })
  /**
   * Run the operation with the fixture's reader and writer after observing lock acquisition.
   *
   * @param operation - Store operation under test.
   * @returns The operation result.
   * @throws Propagates an exception from the hook or operation.
   */
  const lock: WithAuthStoreWriteLock = (operation) => {
    onLock?.()
    return operation(read, write)
  }
  return {
    lock,
    read,
    write,
    saved: () => state,
    replace: (updated: AuthStoreState) => {
      state = updated
    },
  }
}

/**
 * Queue successful JSON responses on the Google fetch mock.
 *
 * @param bodies - Response bodies in request order.
 * @returns No value.
 */
const respond = (...bodies: unknown[]) => {
  for (const body of bodies) {
    send.mockResolvedValueOnce(Response.json(body))
  }
}

const renamed = { channelId: target.channelId, displayName: 'Name from consent' }
const rotated = { ...target, refreshToken: 'replacement-b' }
const preserved = { ...ready, channels: [first, rotated] }
const registered = { ...ready, channels: [first, { ...rotated, displayName: renamed.displayName }] }
const replacement = {
  ...tokens,
  access_token: 'renewed-access',
  refresh_token: rotated.refreshToken,
}
const verifiedChannel = {
  items: [{ id: target.channelId, snippet: { title: 'Verification name' } }],
}

/**
 * Prepare reauthorization of a registered channel that is not selected.
 *
 * @param current - Current store record to compare with the snapshot taken before consent.
 * @returns The mutable store, login controller and operation using the prepared consent request.
 */
const prepareRotation = async (current: Ready = ready) => {
  const store = createStore(current)
  const controller = new AbortController()
  const signal = controller.signal
  const request = await prepare(signal)
  respond(tokens, { items: [{ id: target.channelId, snippet: { title: renamed.displayName } }] })
  return {
    store,
    controller,
    run: (lock: WithAuthStoreWriteLock = store.lock) =>
      completeChannelLogin(lock, { initialState: ready, clientConfig, request, code }, signal),
  }
}

describe('completeChannelLogin', () => {
  it.each(caseRows(cases.issued, { first: null, additional: ready }))(
    '$name',
    async ({ data: initialState }) => {
      const controller = new AbortController()
      const request = await prepare(controller.signal)
      respond(issued, channel)
      const latest = initialState && { ...initialState, activeChannelId: target.channelId }
      const store = createStore(latest, () => expect(send).toHaveBeenCalledTimes(2))
      const result = await completeChannelLogin(
        store.lock,
        { initialState, clientConfig, request, code },
        controller.signal,
      )
      expect(result).toStrictEqual(
        success({ channelId: incoming.channelId, displayName: incoming.displayName }),
      )
      expect(store.saved()).toStrictEqual({
        ...ready,
        channels: [...(latest?.channels ?? []), incoming],
        activeChannelId: latest?.activeChannelId ?? incoming.channelId,
      })
      expect(store.write).toHaveBeenCalledOnce()
      const [exchangeUrl, exchange] = send.mock.calls[0]!
      const [channelUrl, list] = send.mock.calls[1]!
      expect(exchangeUrl).toStrictEqual(new URL('https://oauth2.googleapis.com/token'))
      if (!(exchange?.body instanceof URLSearchParams)) {
        throw new Error('Expected OAuth form data.')
      }
      expect(Object.fromEntries(exchange.body)).toStrictEqual({
        grant_type: 'authorization_code',
        client_id: clientConfig.clientId,
        client_secret: clientConfig.clientSecret,
        code,
        code_verifier: request.codeVerifier,
        redirect_uri: redirectUri,
      })
      expect(new URL(request.authorizationUrl).searchParams.get('code_challenge')).toBe(
        createHash('sha256').update(request.codeVerifier).digest('base64url'),
      )
      expect(
        new URL(channelUrl instanceof Request ? channelUrl.url : channelUrl).searchParams.get(
          'mine',
        ),
      ).toBe('true')
      expect(new Headers(list?.headers).get('authorization')).toBe('Bearer access-from-code')
    },
  )

  it.each(
    caseRows(cases.exchangeAccess, {
      firstReported: {
        initial: null,
        issued: true,
        lookup: false,
        scope: YOUTUBE_READONLY_SCOPE,
        name: EN.AUTH_WRITE_SCOPE_NOT_GRANTED,
        code: 3233,
      },
      firstLookup: {
        initial: null,
        issued: true,
        lookup: true,
        scope: YOUTUBE_READONLY_SCOPE,
        name: EN.AUTH_WRITE_SCOPE_NOT_GRANTED,
        code: 3233,
      },
      existingReported: {
        initial: ready,
        issued: true,
        lookup: false,
        scope: YOUTUBE_READONLY_SCOPE,
        name: EN.AUTH_WRITE_SCOPE_NOT_GRANTED,
        code: 3233,
      },
      existingLookup: {
        initial: ready,
        issued: false,
        lookup: true,
        scope: YOUTUBE_READONLY_SCOPE,
        name: EN.AUTH_WRITE_SCOPE_NOT_GRANTED,
        code: 3233,
      },
      unsupportedLookup: {
        initial: ready,
        issued: false,
        lookup: true,
        scope: 'email',
        name: EN.AUTH_SCOPE_NOT_GRANTED,
        code: 3227,
      },
    }),
  )('$name', async ({ data }) => {
    const signal = new AbortController().signal
    const request = await prepare(signal)
    const onLock = vi.fn()
    const store = createStore(data.initial, onLock)
    respond({
      token_type: tokens.token_type,
      access_token: tokens.access_token,
      ...(data.issued ? { refresh_token: 'new-grant' } : {}),
      ...(data.lookup ? {} : { scope: data.scope }),
    })
    const urls = ['https://oauth2.googleapis.com/token']
    if (data.lookup) {
      respond({ scope: data.scope, expires_in: 600 })
      urls.push('https://oauth2.googleapis.com/tokeninfo')
    }

    const result = await completeChannelLogin(
      store.lock,
      { initialState: data.initial, clientConfig, request, code },
      signal,
    )
    expectAuthFailure(result, data.name, data.code)
    expect(
      send.mock.calls.map(([input]) => new URL(input instanceof Request ? input.url : input).href),
    ).toStrictEqual(urls)
    expect(onLock).not.toHaveBeenCalled()
    expect(store.read).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.initial)
  })

  it.each(caseRows(cases.storedGrantReadOnly, { unchanged: false, rotated: true }))(
    '$name',
    async ({ data: rotates }) => {
      const { store, run } = await prepareRotation()
      respond(
        {
          ...tokens,
          access_token: 'renewed-access',
          scope: YOUTUBE_READONLY_SCOPE,
          ...(rotates ? { refresh_token: rotated.refreshToken } : {}),
        },
        verifiedChannel,
      )
      const result = await run()
      expectAuthFailure(result, EN.AUTH_WRITE_SCOPE_NOT_GRANTED, 3233)
      expect(send).toHaveBeenCalledTimes(4)
      expect(store.read).toHaveBeenCalledOnce()
      expect(store.write).toHaveBeenCalledTimes(rotates ? 1 : 0)
      expect(store.saved()).toStrictEqual(rotates ? preserved : ready)
    },
  )

  it(caseTitle(cases.reauthorize), async () => {
    const signal = new AbortController().signal
    const request = await prepare(signal)
    const lockAfterRequests: number[] = []
    const store = createStore(ready, () => {
      lockAfterRequests.push(send.mock.calls.length)
    })
    respond(
      tokens,
      { items: [{ id: target.channelId }] },
      {
        token_type: 'Bearer',
        access_token: 'renewed-access',
        scope: YOUTUBE_FORCE_SSL_SCOPE,
      },
      { items: [{ id: target.channelId, snippet: { title: 'Verification name' } }] },
    )
    expect(
      await completeChannelLogin(
        store.lock,
        { initialState: ready, clientConfig, request, code },
        signal,
      ),
    ).toStrictEqual(success({ channelId: target.channelId, displayName: null }))
    const refresh = send.mock.calls[2]![1]?.body
    if (!(refresh instanceof URLSearchParams)) {
      throw new Error('Expected OAuth form data.')
    }
    expect(refresh.get('refresh_token')).toBe(target.refreshToken)
    expect(new Headers(send.mock.calls[3]![1]?.headers).get('authorization')).toBe(
      'Bearer renewed-access',
    )
    expect(lockAfterRequests).toStrictEqual([2, 4])
    expect(store.read).toHaveBeenCalledTimes(2)
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(ready)
  })

  it(caseTitle(cases.rotate), async () => {
    const { store, run } = await prepareRotation()
    respond(replacement, verifiedChannel)
    expect(await run()).toStrictEqual(success(renamed))
    expect(store.write.mock.calls.map(([record]): unknown => JSON.parse(record))).toStrictEqual([
      preserved,
      registered,
    ])
    expect(store.saved()).toStrictEqual(registered)
    expect(store.write.mock.invocationCallOrder[0]!).toBeGreaterThan(
      send.mock.invocationCallOrder[3]!,
    )
  })

  it.each(caseRows(cases.cancelRotation, { refresh: 'refresh', verify: 'verify' } as const))(
    '$name',
    async ({ data }) => {
      const { store, controller, run } = await prepareRotation()
      if (data === 'verify') {
        respond(replacement)
      }
      send.mockImplementationOnce(() => {
        controller.abort()
        return Promise.resolve(Response.json(data === 'refresh' ? replacement : verifiedChannel))
      })
      if (data === 'refresh') {
        respond(verifiedChannel)
      }

      expectAuthFailure(await run(), EN.AUTH_LOGIN_ABORTED, 3208)
      expect(send).toHaveBeenCalledTimes(4)
      expect(store.write).toHaveBeenCalledOnce()
      expect(store.write.mock.invocationCallOrder[0]!).toBeGreaterThan(
        send.mock.invocationCallOrder[3]!,
      )
      expect(store.saved()).toStrictEqual(preserved)
    },
  )

  it.each(
    caseRows(cases.unverifiedRotation, {
      mismatch: {
        token: replacement,
        response: { items: [{ id: first.channelId }] },
        name: EN.AUTH_CHANNEL_TOKEN_MISMATCH,
        code: 3211,
      },
      collision: {
        token: { ...replacement, refresh_token: first.refreshToken },
        response: verifiedChannel,
        name: EN.AUTH_CHANNEL_TOKEN_MISMATCH,
        code: 3211,
      },
      missing: {
        token: replacement,
        response: { items: [] },
        name: EN.AUTH_CHANNEL_UNCONFIRMED,
        code: 3205,
      },
    }),
  )('$name', async ({ data }) => {
    const { store, run } = await prepareRotation()
    respond(data.token, data.response)
    expectAuthFailure(await run(), data.name, data.code)
    expect(send).toHaveBeenCalledTimes(4)
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(ready)
  })

  it(caseTitle(cases.beforeRefreshConflict), async () => {
    const changed = { ...ready, channels: [first, { ...target, refreshToken: 'changed' }] }
    const { store, run } = await prepareRotation(changed)
    expectAuthFailure(await run(), EN.AUTH_REGISTRATION_CHANGED, 3210)
    expect(send).toHaveBeenCalledTimes(2)
    expect(store.read).toHaveBeenCalledOnce()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(changed)
  })

  it.each(caseRows(cases.afterRotation, { conflict: 'conflict', selection: 'selection' } as const))(
    '$name',
    async ({ data }) => {
      const { store, run } = await prepareRotation()
      respond(replacement, verifiedChannel)
      const concurrent =
        data === 'selection'
          ? { ...preserved, activeChannelId: target.channelId }
          : { ...preserved, channels: [{ ...first, displayName: 'Concurrent' }, rotated] }
      let locks = 0
      const lock: WithAuthStoreWriteLock = (operation) => {
        if (++locks === 2) {
          expect(store.saved()).toStrictEqual(preserved)
          store.replace(concurrent)
        }
        return store.lock(operation)
      }
      const result = await run(lock)
      if (data === 'selection') {
        expect(result).toStrictEqual(success(renamed))
        expect(store.saved()).toStrictEqual({ ...registered, activeChannelId: target.channelId })
        expect(store.write).toHaveBeenCalledTimes(2)
      } else {
        expectAuthFailure(result, EN.AUTH_REGISTRATION_CHANGED, 3210)
        expect(store.saved()).toStrictEqual(concurrent)
        expect(store.write).toHaveBeenCalledOnce()
      }
      expect(locks).toBe(2)
    },
  )

  it.each(caseRows(cases.rotationWriteFailure, { preservation: 1, registration: 2 }))(
    '$name',
    async ({ data: failedWrite }) => {
      const { store, run } = await prepareRotation()
      const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
      respond(replacement, verifiedChannel)
      if (failedWrite === 2) {
        store.write.mockImplementationOnce(store.write.getMockImplementation()!)
      }
      store.write.mockResolvedValueOnce(problem)
      expect(await run()).toBe(problem)
      expect(store.write).toHaveBeenCalledTimes(failedWrite)
      expect(store.saved()).toStrictEqual(failedWrite === 1 ? ready : preserved)
    },
  )

  it.each(
    caseRows(cases.stopped, {
      aborted: {
        initial: ready,
        aborted: true,
        bodies: [],
        name: EN.AUTH_LOGIN_ABORTED,
        expectedCode: 3208,
      },
      revoking: {
        initial: revoking,
        aborted: false,
        bodies: [],
        name: EN.AUTH_REVOCATION_IN_PROGRESS,
        expectedCode: 3209,
      },
      exchange: {
        initial: ready,
        aborted: false,
        bodies: [{}],
        name: EN.AUTH_TOKEN_RESPONSE_INVALID,
        expectedCode: 3226,
      },
      scope: {
        initial: ready,
        aborted: false,
        bodies: [{ ...issued, scope: 'email' }],
        name: EN.AUTH_SCOPE_NOT_GRANTED,
        expectedCode: 3227,
      },
      channel: {
        initial: ready,
        aborted: false,
        bodies: [issued, { items: [] }],
        name: EN.AUTH_CHANNEL_UNCONFIRMED,
        expectedCode: 3205,
      },
      refresh: {
        initial: ready,
        aborted: false,
        bodies: [tokens, channel],
        name: EN.AUTH_REFRESH_TOKEN_REQUIRED,
        expectedCode: 3228,
      },
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const request = await prepare(controller.signal)
    const store = createStore(data.initial)
    respond(...data.bodies)
    if (data.aborted) {
      controller.abort()
    }
    const result = await completeChannelLogin(
      store.lock,
      { initialState: data.initial, clientConfig, request, code },
      controller.signal,
    )
    expectAuthFailure(result, data.name, data.expectedCode)
    expect(send).toHaveBeenCalledTimes(data.bodies.length)
    expect(store.read).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.initial)
  })

  it(caseTitle(cases.propagation), async () => {
    const signal = new AbortController().signal
    const request = await prepare(signal)
    const store = createStore(ready)
    respond(issued)
    const expected = failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } })
    using fetchChannel = vi.spyOn(loginChannel, 'fetchLoginChannel').mockResolvedValueOnce(expected)
    expect(
      await completeChannelLogin(
        store.lock,
        { initialState: ready, clientConfig, request, code },
        signal,
      ),
    ).toBe(expected)
    expect(fetchChannel).toHaveBeenCalledExactlyOnceWith(tokens.access_token, signal)
    expect(store.read).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.save, {
      changed: {
        current: { ...ready, channels: [first] },
        abort: false,
        name: EN.AUTH_REGISTRATION_CHANGED,
        expectedCode: 3210,
      },
      cancelled: { current: ready, abort: true, name: EN.AUTH_LOGIN_ABORTED, expectedCode: 3208 },
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const request = await prepare(controller.signal)
    respond(issued, channel)
    using save = vi.spyOn(loginRegistration, 'saveLoginChannel')
    const store = createStore(data.current, () => {
      expect(send).toHaveBeenCalledTimes(2)
      if (data.abort) {
        controller.abort()
      }
    })
    const result = await completeChannelLogin(
      store.lock,
      { initialState: ready, clientConfig, request, code },
      controller.signal,
    )
    expect(save).toHaveBeenCalledOnce()
    expect(result).toBe(await save.mock.results[0]!.value)
    expectAuthFailure(result, data.name, data.expectedCode)
    expect(store.read).toHaveBeenCalledOnce()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.current)
  })
})
