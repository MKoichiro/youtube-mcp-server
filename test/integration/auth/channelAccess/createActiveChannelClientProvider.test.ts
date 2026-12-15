import { OAuth2Client, type OAuth2ClientOptions } from 'google-auth-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type ActiveChannelClient,
  createActiveChannelClientProvider,
  type GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { completeChannelLogin } from '#src/auth/login/completeChannelLogin'
import { createGoogleLoginRequest } from '#src/auth/login/createGoogleLoginRequest'
import type {
  ReadAuthStoreRecord,
  WithAuthStoreWriteLock,
  WriteAuthStoreRecord,
} from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import {
  type ActiveChannelOperation,
  YOUTUBE_FORCE_SSL_SCOPE,
  YOUTUBE_READONLY_SCOPE,
} from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createActiveChannelClientProviderSuite } from '#test/cases/integration/auth/channelAccess/createActiveChannelClientProvider'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = createActiveChannelClientProviderSuite.cases
const first = { channelId: 'channel-a', displayName: 'First', refreshToken: 'token-a' }
const second = { channelId: 'channel-b', displayName: 'Second', refreshToken: 'token-b' }
const ready = {
  version: 1,
  status: 'ready',
  activeChannelId: first.channelId,
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  channels: [first, second],
} satisfies AuthStoreState

const send = vi.hoisted(() => vi.fn<typeof fetch>())
vi.mock('#src/auth/store/resolveAuthStore', () => ({ resolveAuthStore: vi.fn() }))

// Capture Google HTTP requests built by OAuth2Client and the YouTube client.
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
 * Prepare a mutable authorization record for the active-channel provider.
 *
 * @returns Read, write and lock mocks and a way to replace the stored state.
 */
const prepareStore = () => {
  let record = JSON.stringify(ready)
  const read = vi.fn<ReadAuthStoreRecord>(() => Promise.resolve(success(record)))
  const write = vi.fn<WriteAuthStoreRecord>((value) => {
    record = value
    return Promise.resolve(success(undefined))
  })
  const lock = mockAuthStoreWriteLock((operation) => operation(read, write))
  vi.mocked(resolveAuthStore).mockReturnValue(success({ readRecord: read, withWriteLock: lock }))
  return {
    read,
    write,
    lock,
    replace: (state: AuthStoreState) => {
      record = JSON.stringify(state)
    },
  }
}

/**
 * Queue a successful Google token exchange or refresh.
 *
 * @param access - Access token to issue.
 * @param extra - Optional granted scope, expiry and replacement refresh token for this response.
 * @returns No value.
 */
const queueToken = (
  access: string,
  extra: { expires_in?: number; refresh_token?: string; scope?: string },
) => {
  send.mockResolvedValueOnce(
    Response.json({
      token_type: 'Bearer',
      access_token: access,
      scope: YOUTUBE_READONLY_SCOPE,
      ...extra,
    }),
  )
}

/**
 * Get a usable client from the provider or fail the test.
 *
 * @param get - Active-channel client provider under test.
 * @param operation - Requested operation. Defaults to reading.
 * @param signal - Request signal. Defaults to a fresh signal.
 * @returns The selected channel client.
 * @throws The provider error or cancellation reason if acquisition fails.
 */
const getChannel = async (
  get: GetActiveChannelClient,
  operation: ActiveChannelOperation = 'read',
  signal = new AbortController().signal,
) => {
  const result = await get(operation, signal)
  if (!result.ok) {
    throw result.error
  }
  return result.data
}

/**
 * Request one playlist page and inspect its outgoing authorization.
 *
 * @param channel - Selected channel whose client makes the request.
 * @returns The authorization header, or `null` if absent.
 * @throws If the SDK request fails or its method or destination is unexpected.
 */
const readPage = async (channel: ActiveChannelClient) => {
  send.mockResolvedValueOnce(Response.json({ items: [] }))
  await channel.youtubeClient.playlists.list({ mine: true, part: ['id'] }, { retry: false })
  const [input, options] = send.mock.lastCall!
  const url = new URL(input instanceof Request ? input.url : input)
  expect(url.origin).toBe('https://youtube.googleapis.com')
  expect(url.pathname).toBe('/youtube/v3/playlists')
  expect(options?.method).toBe('GET')
  return new Headers(options?.headers).get('authorization')
}

/**
 * Complete consent for the active channel from its original version 1 record.
 *
 * @param lock - The same store lock used by the active provider.
 * @param signal - Signal shared by request preparation and login.
 * @returns The login result after code exchange and channel verification.
 * @throws If the consent request cannot be prepared.
 */
const reauthorize = async (lock: WithAuthStoreWriteLock, signal: AbortSignal) => {
  const request = await createGoogleLoginRequest(
    ready.clientConfig,
    'http://127.0.0.1:34567/',
    'test-state',
    signal,
  )
  if (!request.ok) {
    throw request.error
  }
  return completeChannelLogin(
    lock,
    { initialState: ready, clientConfig: ready.clientConfig, request: request.data, code: 'code' },
    signal,
  )
}

/**
 * Check that the latest Google call refreshed the expected stored grant.
 *
 * @param token - Expected refresh token in the submitted form.
 * @returns No value.
 * @throws If the latest request differs from the expected token refresh.
 */
const expectRefresh = (token: string) => {
  const [input, options] = send.mock.lastCall!
  expect(new URL(input instanceof Request ? input.url : input).href).toBe(
    'https://oauth2.googleapis.com/token',
  )
  expect(options?.method).toBe('POST')
  if (!(options?.body instanceof URLSearchParams)) {
    throw new Error('Expected a token request.')
  }
  expect(options.body.get('grant_type')).toBe('refresh_token')
  expect(options.body.get('refresh_token')).toBe(token)
}

/**
 * Exercise an authorized client with an insert against the mocked Google transport.
 *
 * @param channel - Prepared client whose access token authorizes the request.
 * @returns The bearer header on the outgoing playlist item insert.
 * @throws If the SDK request fails or its method or destination is unexpected.
 */
const insertItem = async (channel: ActiveChannelClient) => {
  send.mockResolvedValueOnce(Response.json({ id: 'added-item' }))
  await channel.youtubeClient.playlistItems.insert(
    {
      part: ['snippet'],
      requestBody: {
        snippet: {
          playlistId: 'playlist-a',
          resourceId: { kind: 'youtube#video', videoId: 'video-a' },
        },
      },
    },
    { retry: false },
  )
  const [input, options] = send.mock.lastCall!
  const url = new URL(input instanceof Request ? input.url : input)
  expect(url.origin).toBe('https://youtube.googleapis.com')
  expect(url.pathname).toBe('/youtube/v3/playlistItems')
  expect(options?.method).toBe('POST')
  return new Headers(options?.headers).get('authorization')
}

beforeEach(() => {
  send.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('createActiveChannelClientProvider', () => {
  it(caseTitle(cases.rotated), async () => {
    vi.stubEnv('GOOGLE_CLOUD_UNIVERSE_DOMAIN', 'alternative.invalid')
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    expect(store.read).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    queueToken('access-a', { expires_in: 600, refresh_token: 'rotated-a' })

    const one = await getChannel(get)
    const two = await getChannel(get)
    expect([one.channelId, two.channelId]).toStrictEqual([first.channelId, first.channelId])
    expect(one.youtubeClient).not.toBe(two.youtubeClient)
    const auth = one.youtubeClient.context._options.auth
    expect(auth).not.toBe(two.youtubeClient.context._options.auth)
    if (!(auth instanceof OAuth2Client)) {
      throw new Error('Expected an OAuth client.')
    }
    expect(auth.credentials).toStrictEqual({ access_token: 'access-a' })
    expect(store.read).toHaveBeenCalledTimes(3)
    expect(store.lock).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(JSON.parse(store.write.mock.calls[0]![0])).toStrictEqual({
      ...ready,
      channels: [{ ...first, refreshToken: 'rotated-a' }, second],
    })
    expect(send).toHaveBeenCalledTimes(1)
    expect(await readPage(one)).toBe('Bearer access-a')
    expect(await readPage(two)).toBe('Bearer access-a')
    expect(send).toHaveBeenCalledTimes(3)
  })

  it(caseTitle(cases.writeAfterConsent), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    const signal = new AbortController().signal
    queueToken('read-access', { expires_in: 600 })
    expect(await readPage(await getChannel(get))).toBe('Bearer read-access')
    queueToken('still-read-only', { expires_in: 600 })
    expectAuthFailure(await get('write', signal), EN.AUTH_WRITE_SCOPE_NOT_GRANTED, 3233)
    expectRefresh(first.refreshToken)
    expect(send).toHaveBeenCalledTimes(3)

    const channel = { items: [{ id: first.channelId, snippet: { title: first.displayName } }] }
    queueToken('code-access', { scope: YOUTUBE_FORCE_SSL_SCOPE })
    send.mockResolvedValueOnce(Response.json(channel))
    queueToken('verified-access', { scope: YOUTUBE_FORCE_SSL_SCOPE })
    send.mockResolvedValueOnce(Response.json(channel))
    expect(await reauthorize(store.lock, signal)).toStrictEqual(
      success({ channelId: first.channelId, displayName: first.displayName }),
    )

    queueToken('write-access', { expires_in: 600, scope: YOUTUBE_FORCE_SSL_SCOPE })
    const upgraded = await getChannel(get, 'write')
    expectRefresh(first.refreshToken)
    expect(await insertItem(upgraded)).toBe('Bearer write-access')
    const nextWrite = await getChannel(get, 'write')
    const nextRead = await getChannel(get, 'read')
    expect(send).toHaveBeenCalledTimes(9)
    expect(await readPage(nextWrite)).toBe('Bearer write-access')
    expect(await readPage(nextRead)).toBe('Bearer write-access')

    const restarted = createActiveChannelClientProvider()
    queueToken('restart-access', { expires_in: 600, scope: YOUTUBE_FORCE_SSL_SCOPE })
    const afterRestart = await getChannel(restarted, 'write')
    expectRefresh(first.refreshToken)
    expect(await insertItem(afterRestart)).toBe('Bearer restart-access')
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.commentWriteMismatch), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    const signal = new AbortController().signal

    expectAuthFailure(
      await get('write', signal, second.channelId),
      EN.AUTH_EXPECTED_CHANNEL_MISMATCH,
      3237,
    )
    expect(store.read).toHaveBeenCalledOnce()
    expect(store.lock).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.commentWriteAfterSwitch), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    const signal = new AbortController().signal
    queueToken('first-write-access', { expires_in: 600, scope: YOUTUBE_FORCE_SSL_SCOPE })
    const previous = await get('write', signal, first.channelId)
    if (!previous.ok) {
      throw previous.error
    }
    expect(previous.data.channelId).toBe(first.channelId)
    expectRefresh(first.refreshToken)

    store.replace({ ...ready, activeChannelId: second.channelId })
    expectAuthFailure(
      await get('write', signal, first.channelId),
      EN.AUTH_EXPECTED_CHANNEL_MISMATCH,
      3237,
    )
    expectAuthFailure(await previous.data.confirmStillActive(), EN.AUTH_REGISTRATION_CHANGED, 3210)
    expect(store.lock).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.commentsAfterConsent), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    const signal = new AbortController().signal
    queueToken('initial-read', { expires_in: 600 })
    await getChannel(get, 'read')
    expectRefresh(first.refreshToken)

    queueToken('still-read-only', { expires_in: 600 })
    expectAuthFailure(
      await get('readComments', signal),
      EN.AUTH_COMMENT_READ_SCOPE_NOT_GRANTED,
      3236,
    )
    expectRefresh(first.refreshToken)
    expect(send).toHaveBeenCalledTimes(2)
    expect(await readPage(await getChannel(get, 'read'))).toBe('Bearer still-read-only')

    const channel = { items: [{ id: first.channelId, snippet: { title: first.displayName } }] }
    queueToken('code-access', { scope: YOUTUBE_FORCE_SSL_SCOPE })
    send.mockResolvedValueOnce(Response.json(channel))
    queueToken('verified-access', { scope: YOUTUBE_FORCE_SSL_SCOPE })
    send.mockResolvedValueOnce(Response.json(channel))
    expect(await reauthorize(store.lock, signal)).toStrictEqual(
      success({ channelId: first.channelId, displayName: first.displayName }),
    )

    queueToken('comment-access', { expires_in: 600, scope: YOUTUBE_FORCE_SSL_SCOPE })
    const upgraded = await getChannel(get, 'readComments')
    expectRefresh(first.refreshToken)
    const reused = await getChannel(get, 'readComments')
    expect(send).toHaveBeenCalledTimes(8)
    expect(await readPage(upgraded)).toBe('Bearer comment-access')
    expect(await readPage(reused)).toBe('Bearer comment-access')
  })

  it(caseTitle(cases.commentsAfterChannelSwitch), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    const signal = new AbortController().signal
    queueToken('first-comment-access', { expires_in: 600, scope: YOUTUBE_FORCE_SSL_SCOPE })
    const previous = await getChannel(get, 'readComments')
    expect(previous.channelId).toBe(first.channelId)
    expectRefresh(first.refreshToken)

    store.replace({ ...ready, activeChannelId: second.channelId })
    expectAuthFailure(await previous.confirmStillActive(), EN.AUTH_REGISTRATION_CHANGED, 3210)
    queueToken('second-read-only', { expires_in: 600 })
    expectAuthFailure(
      await get('readComments', signal),
      EN.AUTH_COMMENT_READ_SCOPE_NOT_GRANTED,
      3236,
    )
    expectRefresh(second.refreshToken)

    queueToken('second-comment-access', { expires_in: 600, scope: YOUTUBE_FORCE_SSL_SCOPE })
    const current = await getChannel(get, 'readComments')
    expectRefresh(second.refreshToken)
    expect(current.channelId).toBe(second.channelId)
    expect(await current.confirmStillActive()).toStrictEqual(success(undefined))
    expect(send).toHaveBeenCalledTimes(3)
    expect(await readPage(current)).toBe('Bearer second-comment-access')
  })

  it.each(
    caseRows(cases.readAfterFailedConsent, {
      cancelled: { abort: true, error: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      denied: { abort: false, error: EN.AUTH_WRITE_SCOPE_NOT_GRANTED, code: 3233 },
    }),
  )('$name', async ({ data }) => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('cached-access', { expires_in: 600 })
    expect(await readPage(await getChannel(get))).toBe('Bearer cached-access')

    const controller = new AbortController()
    const channel = { items: [{ id: first.channelId, snippet: { title: 'Name from consent' } }] }
    queueToken('code-access', { scope: YOUTUBE_FORCE_SSL_SCOPE })
    send.mockResolvedValueOnce(Response.json(channel))
    send.mockImplementationOnce(() => {
      if (data.abort) {
        controller.abort()
      }
      return Promise.resolve(
        Response.json({
          token_type: 'Bearer',
          access_token: 'verified-access',
          refresh_token: 'rotated-a',
          scope: data.abort ? YOUTUBE_FORCE_SSL_SCOPE : YOUTUBE_READONLY_SCOPE,
        }),
      )
    })
    send.mockResolvedValueOnce(Response.json(channel))
    expectAuthFailure(await reauthorize(store.lock, controller.signal), data.error, data.code)
    expect(store.write).toHaveBeenCalledOnce()
    expect(JSON.parse(store.write.mock.calls[0]![0])).toStrictEqual({
      ...ready,
      channels: [{ ...first, refreshToken: 'rotated-a' }, second],
    })

    queueToken('continued-read', { expires_in: 600 })
    const nextRead = await getChannel(get)
    expectRefresh('rotated-a')
    expect(await readPage(nextRead)).toBe('Bearer continued-read')
  })

  it(caseTitle(cases.writeDeniedAfterRotation), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('first-access', { expires_in: 600 })
    await getChannel(get, 'read')

    queueToken('next-access', { expires_in: 600, refresh_token: 'rotated-a' })
    const result = await get('write', new AbortController().signal)
    expectAuthFailure(result, EN.AUTH_WRITE_SCOPE_NOT_GRANTED, 3233)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(JSON.parse(store.write.mock.calls[0]![0])).toStrictEqual({
      ...ready,
      channels: [{ ...first, refreshToken: 'rotated-a' }, second],
    })
    expect(send).toHaveBeenCalledTimes(2)
    const nextRead = await getChannel(get, 'read')
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(2)
    expect(await readPage(nextRead)).toBe('Bearer next-access')
  })

  it(caseTitle(cases.writeWithoutYoutubeAccess), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('first-access', { expires_in: 600 })
    await getChannel(get, 'read')

    queueToken('unrelated-access', { expires_in: 600, scope: 'openid' })
    expectAuthFailure(
      await get('write', new AbortController().signal),
      EN.AUTH_SCOPE_NOT_GRANTED,
      3227,
    )
    expect(send).toHaveBeenCalledTimes(2)
    expect(store.write).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.changed, {
      channel: {
        state: { ...ready, activeChannelId: second.channelId },
        channel: second,
      },
      token: {
        state: { ...ready, channels: [{ ...first, refreshToken: 'other-token' }, second] },
        channel: { ...first, refreshToken: 'other-token' },
      },
      clientId: {
        state: { ...ready, clientConfig: { ...ready.clientConfig, clientId: 'other-id' } },
        channel: first,
      },
      clientSecret: {
        state: { ...ready, clientConfig: { ...ready.clientConfig, clientSecret: 'other-secret' } },
        channel: first,
      },
    }),
  )('$name', async ({ data }) => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('first-access', { expires_in: 600 })
    const original = await getChannel(get)
    store.replace(data.state)
    queueToken('next-access', { expires_in: 600 })
    const current = await getChannel(get)

    expect(current.channelId).toBe(data.channel.channelId)
    expect(send).toHaveBeenCalledTimes(2)
    const [input, options] = send.mock.calls[1]!
    expect(new URL(input instanceof Request ? input.url : input).href).toBe(
      'https://oauth2.googleapis.com/token',
    )
    expect(options?.method).toBe('POST')
    if (!(options?.body instanceof URLSearchParams)) {
      throw new Error('Expected a token request.')
    }
    expect(Object.fromEntries(options.body)).toStrictEqual({
      grant_type: 'refresh_token',
      refresh_token: data.channel.refreshToken,
      client_id: data.state.clientConfig.clientId,
      client_secret: data.state.clientConfig.clientSecret,
    })
    expect(await readPage(current)).toBe('Bearer next-access')
    expect(await readPage(original)).toBe('Bearer first-access')
    expect(store.lock).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.confirmSelection), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('access-a', {})
    const earlier = await getChannel(get)
    store.replace({ ...ready, activeChannelId: second.channelId })
    queueToken('access-b', {})
    const later = await getChannel(get)
    expect(store.read).toHaveBeenCalledTimes(4)

    expectAuthFailure(await earlier.confirmStillActive(), EN.AUTH_REGISTRATION_CHANGED, 3210)
    expect(await later.confirmStillActive()).toStrictEqual(success(undefined))
    expect(store.read).toHaveBeenCalledTimes(6)
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.confirmCancellation), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    const controller = new AbortController()
    queueToken('access-a', { expires_in: 600 })
    const earlier = await getChannel(get)
    const later = await getChannel(get, 'read', controller.signal)
    const reason = new Error('request cancelled')
    controller.abort(reason)
    store.read.mockClear()

    await expect(later.confirmStillActive()).rejects.toBe(reason)
    expect(store.read).not.toHaveBeenCalled()
    expect(await earlier.confirmStillActive()).toStrictEqual(success(undefined))
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.confirmStoreFailure), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('access-a', { expires_in: 600 })
    const channel = await getChannel(get)
    const locked = failure(EN.AUTH_STORE_LOCKED)
    store.read.mockResolvedValueOnce(locked)

    expect(await channel.confirmStillActive()).toBe(locked)
    expect(await channel.confirmStillActive()).toStrictEqual(success(undefined))
    expect(store.read).toHaveBeenCalledTimes(4)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.metadata), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('access-a', { expires_in: 600 })
    await getChannel(get)
    store.replace({
      ...ready,
      channels: [
        { ...second, refreshToken: 'other-grant' },
        { ...first, displayName: 'Renamed' },
      ],
    })

    expect(await readPage(await getChannel(get))).toBe('Bearer access-a')
    expect(store.read).toHaveBeenCalledTimes(3)
    expect(store.lock).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.expiry), async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const start = Date.UTC(2026, 0, 1)
    vi.setSystemTime(start)
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('short-access', { expires_in: 2 })
    await getChannel(get)
    vi.setSystemTime(start + 1999)
    expect(await readPage(await getChannel(get))).toBe('Bearer short-access')
    expect(store.lock).toHaveBeenCalledTimes(1)

    vi.setSystemTime(start + 2000)
    queueToken('next-access', { expires_in: 60 })
    expect(await readPage(await getChannel(get))).toBe('Bearer next-access')
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(4)
  })

  it(caseTitle(cases.unknownExpiry), async () => {
    const store = prepareStore()
    const get = createActiveChannelClientProvider()
    queueToken('once', {})
    expect(await readPage(await getChannel(get))).toBe('Bearer once')
    queueToken('next-access', { expires_in: 60 })
    expect(await readPage(await getChannel(get))).toBe('Bearer next-access')
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(4)
  })

  it(caseTitle(cases.independent), async () => {
    const store = prepareStore()
    const getFirst = createActiveChannelClientProvider()
    const getSecond = createActiveChannelClientProvider()
    queueToken('first-access', { expires_in: 600 })
    await getChannel(getFirst)
    queueToken('other-access', { expires_in: 600 })
    expect(await readPage(await getChannel(getSecond))).toBe('Bearer other-access')
    expect(await readPage(await getChannel(getFirst))).toBe('Bearer first-access')
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(4)
  })
})
