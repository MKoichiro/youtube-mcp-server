import { createHash } from 'node:crypto'

import type { OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import type { AuthStoreState } from '#src/auth/authStoreState'
import { completeChannelLogin } from '#src/auth/completeChannelLogin'
import { createGoogleLoginRequest } from '#src/auth/createGoogleLoginRequest'
import type { WithAuthStoreWriteLock } from '#src/auth/updateAuthStoreState'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { completeChannelLoginSuite } from '#test/cases/integration/auth/completeChannelLogin'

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
const tokens = { token_type: 'Bearer', access_token: 'access-from-code' }
const issued = { ...tokens, refresh_token: incoming.refreshToken }
const channel = { items: [{ id: incoming.channelId, snippet: { title: incoming.displayName } }] }
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// SDK で実際に生成した同意 URL とクライアントを使い，Google への HTTP 送信だけを置き換える．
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

const prepare = async (signal: AbortSignal) => {
  const prepared = await createGoogleLoginRequest(
    clientConfig,
    redirectUri,
    'example-state',
    signal,
  )
  if (!prepared.ok) {
    throw new Error(prepared.error)
  }
  return prepared.data
}

const createStore = (current: AuthStoreState | null, onLock?: () => void) => {
  let state = current
  const read = vi.fn(() => Promise.resolve(success(state === null ? null : JSON.stringify(state))))
  const write = vi.fn((value: string) => {
    state = JSON.parse(value) as AuthStoreState
    return Promise.resolve(success(undefined))
  })
  const lock: WithAuthStoreWriteLock = (operation) => {
    onLock?.()
    return operation(read, write)
  }
  return { lock, read, write, saved: () => state }
}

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
      aborted: { initial: ready, aborted: true, bodies: [], error: 'login-aborted' },
      revoking: { initial: revoking, aborted: false, bodies: [], error: 'revocation-in-progress' },
      exchange: { initial: ready, aborted: false, bodies: [{}], error: 'invalid-token-response' },
      channel: {
        initial: ready,
        aborted: false,
        bodies: [issued, { items: [] }],
        error: 'login-channel-unconfirmed',
      },
      refresh: {
        initial: ready,
        aborted: false,
        bodies: [tokens, channel],
        error: 'refresh-token-required',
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
    expect(
      await completeChannelLogin(
        store.lock,
        { initialState: data.initial, clientConfig, request, code },
        controller.signal,
      ),
    ).toStrictEqual(failure(data.error))
    expect(send).toHaveBeenCalledTimes(data.bodies.length)
    expect(store.read).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.initial)
  })

  it.each(
    caseRows(cases.save, {
      changed: {
        current: { ...ready, channels: [first] },
        abort: false,
        error: 'registration-changed',
      },
      cancelled: { current: ready, abort: true, error: 'login-aborted' },
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const request = await prepare(controller.signal)
    respond(issued, channel)
    const store = createStore(data.current, () => {
      expect(send).toHaveBeenCalledTimes(2)
      if (data.abort) {
        controller.abort()
      }
    })
    expect(
      await completeChannelLogin(
        store.lock,
        { initialState: ready, clientConfig, request, code },
        controller.signal,
      ),
    ).toStrictEqual(failure(data.error))
    expect(store.read).toHaveBeenCalledOnce()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.current)
  })
})
