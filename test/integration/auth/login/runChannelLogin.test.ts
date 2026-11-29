import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { Server } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'

import { OAuth2Client, type OAuth2ClientOptions } from 'google-auth-library'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import * as desktopClientFile from '#src/auth/clientConfig/readDesktopClientFile'
import * as loginCallback from '#src/auth/login/callback/parseLoginCallback'
import * as googleLogin from '#src/auth/login/createGoogleLoginRequest'
import { runChannelLogin } from '#src/auth/login/runChannelLogin'
import type { AuthStore, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN, type ErrorName } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import * as youtubeApi from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runChannelLoginSuite } from '#test/cases/integration/auth/login/runChannelLogin'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = runChannelLoginSuite.cases
const writeScope = 'https://www.googleapis.com/auth/youtube.force-ssl'
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const other = { channelId: 'a', displayName: 'Existing', refreshToken: 'saved-a' }
const channel = { channelId: 'b', displayName: 'New' }
const ready: Extract<AuthStoreState, { status: 'ready' }> = {
  version: 1,
  status: 'ready',
  channels: [other],
  activeChannelId: other.channelId,
  clientConfig,
}
const changed = { ...ready, channels: [{ ...other, refreshToken: 'replacement' }] }
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// Use a local listener and the SDK and replace outbound Google HTTP requests.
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
 * Create distinct pre-consent and locked reads for the login operation.
 *
 * @param initial - Initial state or `null` for first login.
 * @param current - State under the lock, defaulting to the initial state.
 * @returns Read, lock and write mocks and a reader for the saved state.
 */
const createStore = (initial: AuthStoreState | null, current = initial) => {
  const readRecord = vi.fn<AuthStore['readRecord']>(() =>
    Promise.resolve(success(initial === null ? null : JSON.stringify(initial))),
  )
  let record = current === null ? null : JSON.stringify(current)
  const write = vi.fn<WriteAuthStoreRecord>((value) => {
    record = value
    return Promise.resolve(success(undefined))
  })
  const lockedRead = vi.fn(() => Promise.resolve(success(record)))
  /**
   * Pass the locked reader and writer to the login operation.
   *
   * @param operation - Store update to execute.
   * @returns The result of the update.
   * @throws Propagates an exception from the operation.
   */
  const withWriteLock: AuthStore['withWriteLock'] = (operation) => operation(lockedRead, write)
  return {
    readRecord,
    withWriteLock,
    lockedRead,
    write,
    saved: (): unknown => (record === null ? null : JSON.parse(record)),
  }
}

/**
 * Write a disposable desktop OAuth client configuration for first login.
 *
 * @returns The temporary configuration file path.
 * @throws Rejects if the directory or file cannot be created.
 */
const createClientFile = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'youtube-mcp-login-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'client.json')
  await writeFile(
    path,
    JSON.stringify({
      installed: { client_id: clientConfig.clientId, client_secret: clientConfig.clientSecret },
    }),
  )
  return path
}

/**
 * Start a terminal login while observing consent and controlling cancellation.
 *
 * @param store - Authorization store supplied to login.
 * @param clientFilePath - Optional client configuration path for first login. Omit for a registered client.
 * @param onShow - Optional hook invoked when the consent URL is displayed.
 * @returns A controller, the login result, a consent URL waiter and a display spy.
 */
const begin = (store: AuthStore, clientFilePath?: string, onShow?: () => void) => {
  const controller = new AbortController()
  const showAuthorizationUrl = vi.fn<(url: string) => undefined>()
  const shown = new Promise<URL>((resolve) => {
    showAuthorizationUrl.mockImplementation((url) => {
      resolve(new URL(url))
      onShow?.()
    })
  })
  const result = runChannelLogin(store, {
    signal: controller.signal,
    showAuthorizationUrl,
    ...(clientFilePath === undefined ? {} : { clientFilePath }),
  })
  onTestFinished(async () => {
    controller.abort()
    await result
  })
  /**
   * Wait for the consent URL while watching for premature login completion.
   *
   * @returns The displayed consent URL.
   * @throws Rejects if login ends before a URL is displayed.
   */
  const consent = () =>
    Promise.race([
      shown,
      result.then((): never => {
        throw new Error('Login ended before displaying the consent URL.')
      }),
    ])
  return { controller, result, consent, showAuthorizationUrl }
}

/**
 * Check and extract the loopback callback address from the consent request.
 *
 * @param consent - Google authorization URL presented by login.
 * @returns The verified loopback redirect URL.
 * @throws If the redirect is invalid or its host, protocol or port is unexpected.
 */
const callbackUrl = (consent: URL) => {
  const redirect = new URL(consent.searchParams.get('redirect_uri') ?? '')
  expect(redirect.protocol).toBe('http:')
  expect(redirect.hostname).toBe('127.0.0.1')
  expect(Number(redirect.port)).toBeGreaterThan(0)
  return redirect
}

/**
 * Send callback query parameters to the login listener.
 *
 * @param redirect - Loopback address advertised by the login request.
 * @param params - Callback query parameters.
 * @returns The HTTP status after reading the response body.
 * @throws Rejects if the HTTP request or response read fails.
 */
const sendCallback = async (redirect: URL, params: Record<string, string>) => {
  const callback = new URL(redirect)
  callback.search = new URLSearchParams(params).toString()
  const response = await fetch(callback, { redirect: 'error', headers: { connection: 'close' } })
  await response.text()
  return response.status
}

/**
 * Verify that the login listener released its port by binding a new server.
 *
 * @param redirect - Callback address previously used for login.
 * @returns Resolves after the probe binds and closes.
 * @throws Rejects if the port cannot be rebound.
 */
const expectPortReleased = async (redirect: URL) => {
  await using probe = createServer()
  await once(probe.listen(Number(redirect.port), redirect.hostname), 'listening')
}

/**
 * Check the public failure returned by login.
 *
 * @param result - Login outcome under test.
 * @param expected - Expected name, code and optional diagnostic reason.
 * @returns No value.
 * @throws If the result succeeds or its error fields differ from the expectation.
 */
const expectLoginFailure = (
  result: Result<unknown>,
  expected: { name: ErrorName; code: number; reason?: string },
) => {
  expectAuthFailure(
    result,
    expected.name,
    expected.code,
    expected.reason === undefined ? {} : { reason: expected.reason },
  )
}

describe('runChannelLogin', () => {
  it.each(
    caseRows(cases.register, {
      first: { initial: null, current: null, error: null },
      additional: { initial: ready, current: ready, error: null },
      changed: {
        initial: ready,
        current: changed,
        error: { name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
      },
      ambiguous: {
        initial: ready,
        current: ready,
        error: { name: EN.AUTH_CHANNEL_UNCONFIRMED, code: 3205 },
      },
      unavailable: {
        initial: ready,
        current: ready,
        error: { name: EN.AUTH_STORE_UNAVAILABLE, code: 3204 },
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.initial, data.current)
    if (data.error?.name === EN.AUTH_STORE_UNAVAILABLE) {
      store.write.mockResolvedValueOnce(failure(EN.AUTH_STORE_UNAVAILABLE))
    }
    const login = begin(store, data.initial === null ? await createClientFile() : undefined)
    const url = await login.consent()
    const redirect = callbackUrl(url)
    const state = url.searchParams.get('state') ?? ''
    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.searchParams.get('client_id')).toBe(clientConfig.clientId)
    expect(url.searchParams.getAll('scope')).toStrictEqual([writeScope])
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/u)
    expect(store.lockedRead).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    send
      .mockImplementationOnce(async () => {
        await expectPortReleased(redirect)
        return Response.json({
          token_type: 'Bearer',
          access_token: 'issued-access',
          refresh_token: 'issued-refresh',
        })
      })
      .mockResolvedValueOnce(Response.json({ scope: writeScope }))
      .mockResolvedValueOnce(
        Response.json({
          items:
            data.error?.name === EN.AUTH_CHANNEL_UNCONFIRMED
              ? [{ id: 'a' }, { id: 'b' }]
              : [{ id: channel.channelId, snippet: { title: channel.displayName } }],
        }),
      )
    expect(await sendCallback(redirect, { state, code: 'example-code' })).toBe(200)
    const result = await login.result
    expect(login.showAuthorizationUrl).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledTimes(3)
    const [lookupUrl, lookup] = send.mock.calls[1]!
    expect(lookupUrl).toStrictEqual(new URL('https://oauth2.googleapis.com/tokeninfo'))
    expect(new Headers(lookup?.headers).get('authorization')).toBe('Bearer issued-access')
    const body = send.mock.calls[0]![1]?.body
    if (!(body instanceof URLSearchParams)) {
      throw new Error('Expected an OAuth code exchange.')
    }
    expect(body.get('redirect_uri')).toBe(redirect.href)
    expect(body.get('code')).toBe('example-code')
    expect(
      createHash('sha256')
        .update(body.get('code_verifier') ?? '')
        .digest('base64url'),
    ).toBe(url.searchParams.get('code_challenge'))
    expect(store.lockedRead).toHaveBeenCalledTimes(
      data.error?.name === EN.AUTH_CHANNEL_UNCONFIRMED ? 0 : 1,
    )
    if (data.error !== null) {
      expectLoginFailure(result, data.error)
      expect(store.write).toHaveBeenCalledTimes(
        data.error?.name === EN.AUTH_STORE_UNAVAILABLE ? 1 : 0,
      )
      if (data.error.name === EN.AUTH_STORE_UNAVAILABLE) {
        expect(result).toBe(await store.write.mock.results[0]!.value)
      }
      expect(store.saved()).toStrictEqual(data.current)
    } else {
      expect(result).toStrictEqual(success(channel))
      expect(store.write).toHaveBeenCalledOnce()
      expect(store.saved()).toStrictEqual({
        ...ready,
        channels: [
          ...(data.initial?.channels ?? []),
          { ...channel, refreshToken: 'issued-refresh' },
        ],
        activeChannelId: data.initial?.activeChannelId ?? channel.channelId,
      })
    }
  })

  it(caseTitle(cases.quotaPropagation), async () => {
    const quota = failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } })
    using request = vi.spyOn(youtubeApi, 'requestYoutubeApi').mockResolvedValueOnce(quota)
    const store = createStore(ready)
    const login = begin(store)
    const url = await login.consent()
    send.mockResolvedValueOnce(
      Response.json({
        token_type: 'Bearer',
        access_token: 'issued-access',
        refresh_token: 'issued-refresh',
        scope: writeScope,
      }),
    )
    expect(
      await sendCallback(callbackUrl(url), {
        state: url.searchParams.get('state') ?? '',
        code: 'example-code',
      }),
    ).toBe(200)
    expect(await login.result).toBe(quota)
    expect(request).toHaveBeenCalledOnce()
    expect(store.lockedRead).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.clientFilePropagation), async () => {
    const path = await createClientFile()
    await writeFile(path, '{')
    using read = vi.spyOn(desktopClientFile, 'readDesktopClientFile')
    using listen = vi.spyOn(Server.prototype, 'listen')
    const store = createStore(null)
    const login = begin(store, path)
    const result = await login.result

    expect(read).toHaveBeenCalledExactlyOnceWith(path)
    expect(result).toBe(await read.mock.results[0]!.value)
    expectLoginFailure(result, {
      name: EN.AUTH_CLIENT_FILE_INVALID,
      code: 3215,
      reason: 'invalid-client-json',
    })
    expect(listen).not.toHaveBeenCalled()
    expect(login.showAuthorizationUrl).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidRecord, {
      syntax: { text: '{', reason: 'invalid-json' },
      state: { text: '{}', reason: 'invalid-state' },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(null)
    store.readRecord.mockResolvedValueOnce(success(data.text))
    using listen = vi.spyOn(Server.prototype, 'listen')
    const login = begin(store)

    expectAuthFailure(await login.result, EN.AUTH_STORE_RECORD_INVALID, 3207, {
      reason: data.reason,
    })
    expect(listen).not.toHaveBeenCalled()
    expect(login.showAuthorizationUrl).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preparationFailure), async () => {
    using prepare = vi.spyOn(googleLogin, 'createGoogleLoginRequest')
    using generate = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockRejectedValueOnce(new Error('Test verifier generation failure.'))
    const store = createStore(ready)
    const login = begin(store)
    const result = await login.result

    expect(prepare).toHaveBeenCalledOnce()
    expect(generate).toHaveBeenCalledOnce()
    expect(result).toBe(await prepare.mock.results[0]!.value)
    expectLoginFailure(result, { name: EN.AUTH_LOGIN_REQUEST_FAILED, code: 3216 })
    await expectPortReleased(new URL(prepare.mock.calls[0]![1]))
    expect(login.showAuthorizationUrl).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.preflight, {
      aborted: {
        initial: ready,
        abort: true,
        locked: false,
        path: undefined,
        error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 },
      },
      locked: {
        initial: ready,
        abort: false,
        locked: true,
        path: undefined,
        error: { name: EN.AUTH_STORE_LOCKED, code: 3203 },
      },
      missingFile: {
        initial: null,
        abort: false,
        locked: false,
        path: undefined,
        error: { name: EN.AUTH_CLIENT_FILE_REQUIRED, code: 3212 },
      },
      unexpectedFile: {
        initial: ready,
        abort: false,
        locked: false,
        path: 'unexpected.json',
        error: { name: EN.AUTH_CLIENT_FILE_UNEXPECTED, code: 3213 },
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.initial)
    if (data.locked) {
      store.readRecord.mockResolvedValueOnce(failure(EN.AUTH_STORE_LOCKED))
    }
    using listen = vi.spyOn(Server.prototype, 'listen')
    const showAuthorizationUrl = vi.fn<() => undefined>()
    const result = await runChannelLogin(store, {
      signal: data.abort ? AbortSignal.abort() : new AbortController().signal,
      showAuthorizationUrl,
      ...(data.path === undefined ? {} : { clientFilePath: data.path }),
    })
    expectLoginFailure(result, data.error)
    expect(store.readRecord).toHaveBeenCalledTimes(data.abort ? 0 : 1)
    if (data.locked) {
      expect(result).toBe(await store.readRecord.mock.results[0]!.value)
    }
    expect(listen).not.toHaveBeenCalled()
    expect(showAuthorizationUrl).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.stop, {
      denied: { action: 'deny', error: { name: EN.AUTH_CONSENT_DENIED, code: 3220 } },
      mismatch: {
        action: 'mismatch',
        error: { name: EN.AUTH_CALLBACK_INVALID, code: 3219, reason: 'state-mismatch' },
      },
      aborted: { action: 'abort', error: { name: EN.AUTH_LOGIN_ABORTED, code: 3208 } },
      displayFailed: {
        action: 'throw',
        error: { name: EN.AUTH_LOGIN_URL_DISPLAY_FAILED, code: 3218 },
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(ready)
    using parse = vi.spyOn(loginCallback, 'parseLoginCallback')
    const login = begin(store, undefined, () => {
      if (data.action === 'throw') {
        throw new Error('Test display failure.')
      }
    })
    const url = await login.consent()
    const redirect = callbackUrl(url)
    if (data.action === 'abort') {
      login.controller.abort()
    } else if (data.action === 'deny') {
      expect(
        await sendCallback(redirect, {
          state: url.searchParams.get('state') ?? '',
          error: 'access_denied',
        }),
      ).toBe(200)
    } else if (data.action === 'mismatch') {
      expect(await sendCallback(redirect, { state: 'different', code: 'example-code' })).toBe(400)
    }
    const result = await login.result
    expectLoginFailure(result, data.error)
    if (data.action === 'deny' || data.action === 'mismatch') {
      expect(parse).toHaveBeenCalledOnce()
      expect(result).toBe(parse.mock.results[0]!.value)
    }
    await expectPortReleased(redirect)
    expect(login.showAuthorizationUrl).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(ready)
  })

  it.each([
    { name: caseTitle(cases.earlyCallback), denied: false },
    { name: caseTitle(cases.earlyDenial), denied: true },
  ])('$name', async ({ denied }) => {
    using parse = vi.spyOn(loginCallback, 'parseLoginCallback')
    using prepare = vi.spyOn(googleLogin, 'createGoogleLoginRequest')
    const resume = new AbortController()
    using generate = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockImplementationOnce(async () => {
        await once(resume.signal, 'abort')
        return { codeChallenge: 'example-challenge', codeVerifier: 'example-verifier' }
      })
    const store = createStore(ready)
    const login = begin(store)
    try {
      await vi.waitFor(() => expect(generate).toHaveBeenCalledOnce())
      const [, redirectUri, state] = prepare.mock.calls[0]!
      const redirect = new URL(redirectUri)
      const params: Record<string, string> = denied
        ? { state, error: 'access_denied' }
        : { state, code: 'early-code' }
      expect(await sendCallback(redirect, params)).toBe(200)
      const result = await login.result
      if (denied) {
        expect(parse).toHaveBeenCalledOnce()
        expect(result).toBe(parse.mock.results[0]!.value)
        expectLoginFailure(result, { name: EN.AUTH_CONSENT_DENIED, code: 3220 })
      } else {
        expectLoginFailure(result, {
          name: EN.AUTH_CALLBACK_INVALID,
          code: 3219,
          reason: 'early-callback',
        })
      }
      await expectPortReleased(redirect)
      expect(login.showAuthorizationUrl).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
      expect(store.lockedRead).not.toHaveBeenCalled()
      expect(store.write).not.toHaveBeenCalled()
    } finally {
      resume.abort()
    }
  })

  it(caseTitle(cases.deadlineDuringPreparation), async () => {
    const deadline = new AbortController()
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    using listen = vi.spyOn(Server.prototype, 'listen')
    using generate = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockImplementationOnce(async () => {
        const server = listen.mock.contexts[0]
        if (!(server instanceof Server)) {
          throw new Error('Expected an open callback listener.')
        }
        const closed = once(server, 'close')
        deadline.abort()
        await closed
        await setImmediate()
        return { codeChallenge: 'example-challenge', codeVerifier: 'example-verifier' }
      })
    const store = createStore(ready)
    const login = begin(store)
    expectLoginFailure(await login.result, { name: EN.AUTH_CALLBACK_TIMEOUT, code: 3222 })
    await setImmediate()
    expect(timer).toHaveBeenCalledWith(600_000)
    expect(generate).toHaveBeenCalledOnce()
    expect(login.showAuthorizationUrl).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.concurrent), async () => {
    const first = begin(createStore(ready))
    const second = begin(createStore(ready))
    const [a, b] = await Promise.all([first.consent(), second.consent()])
    const firstRedirect = callbackUrl(a)
    const secondRedirect = callbackUrl(b)
    expect(firstRedirect.port).not.toBe(secondRedirect.port)
    expect(a.searchParams.get('state')).not.toBe(b.searchParams.get('state'))
    first.controller.abort()
    second.controller.abort()
    for (const result of await Promise.all([first.result, second.result])) {
      expectLoginFailure(result, { name: EN.AUTH_LOGIN_ABORTED, code: 3208 })
    }
    await Promise.all([expectPortReleased(firstRedirect), expectPortReleased(secondRedirect)])
    expect(send).not.toHaveBeenCalled()
  })
})
