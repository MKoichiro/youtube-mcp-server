import { createHash } from 'node:crypto'

import type { OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { completeChannelLogin } from '#src/auth/login/completeChannelLogin'
import { createGoogleLoginRequest } from '#src/auth/login/createGoogleLoginRequest'
import * as loginChannel from '#src/auth/login/fetchLoginChannel'
import * as loginRegistration from '#src/auth/login/saveLoginChannel'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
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
  scope: 'https://www.googleapis.com/auth/youtube.readonly',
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
  const write = vi.fn((value: string) => {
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
  return { lock, read, write, saved: () => state }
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

  it(caseTitle(cases.reauthorize), async () => {
    const signal = new AbortController().signal
    const request = await prepare(signal)
    const store = createStore(ready, () => expect(send).toHaveBeenCalledTimes(4))
    respond(
      tokens,
      { items: [{ id: target.channelId }] },
      {
        token_type: 'Bearer',
        access_token: 'renewed-access',
        scope: 'https://www.googleapis.com/auth/youtube.readonly',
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
    expect(store.read).toHaveBeenCalledOnce()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(ready)
  })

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
