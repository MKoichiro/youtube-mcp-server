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

import { failure, success } from '#lib/result/index'
import type { AuthStoreState } from '#src/auth/authStoreState'
import type { AuthStore } from '#src/auth/resolveAuthStore'
import { runChannelLogin } from '#src/auth/runChannelLogin'
import type { WriteAuthStoreRecord } from '#src/auth/updateAuthStoreState'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runChannelLoginSuite } from '#test/cases/integration/auth/runChannelLogin'

const cases = runChannelLoginSuite.cases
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

// 端末内の待受と SDK は実際に使い，Google への HTTP 送信を置き換える．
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
  const withWriteLock: AuthStore['withWriteLock'] = (operation) => operation(lockedRead, write)
  return {
    readRecord,
    withWriteLock,
    lockedRead,
    write,
    saved: (): unknown => (record === null ? null : JSON.parse(record)),
  }
}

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
  const consent = () =>
    Promise.race([
      shown,
      result.then((): never => {
        throw new Error('Login ended before displaying the consent URL.')
      }),
    ])
  return { controller, result, consent, showAuthorizationUrl }
}

const callbackUrl = (consent: URL) => {
  const redirect = new URL(consent.searchParams.get('redirect_uri') ?? '')
  expect(redirect.protocol).toBe('http:')
  expect(redirect.hostname).toBe('127.0.0.1')
  expect(Number(redirect.port)).toBeGreaterThan(0)
  return redirect
}

const sendCallback = async (redirect: URL, params: Record<string, string>) => {
  const callback = new URL(redirect)
  callback.search = new URLSearchParams(params).toString()
  const response = await fetch(callback, { redirect: 'error', headers: { connection: 'close' } })
  await response.text()
  return response.status
}

const expectPortReleased = async (redirect: URL) => {
  await using probe = createServer()
  await once(probe.listen(Number(redirect.port), redirect.hostname), 'listening')
}

describe('runChannelLogin', () => {
  it.each(
    caseRows(cases.register, {
      first: { initial: null, current: null, error: null },
      additional: { initial: ready, current: ready, error: null },
      changed: { initial: ready, current: changed, error: 'registration-changed' },
      ambiguous: { initial: ready, current: ready, error: 'login-channel-unconfirmed' },
      unavailable: { initial: ready, current: ready, error: 'unavailable' },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.initial, data.current)
    if (data.error === 'unavailable') {
      store.write.mockResolvedValueOnce(failure('unavailable'))
    }
    const login = begin(store, data.initial === null ? await createClientFile() : undefined)
    const url = await login.consent()
    const redirect = callbackUrl(url)
    const state = url.searchParams.get('state') ?? ''
    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.searchParams.get('client_id')).toBe(clientConfig.clientId)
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
      .mockResolvedValueOnce(
        Response.json({
          items:
            data.error === 'login-channel-unconfirmed'
              ? [{ id: 'a' }, { id: 'b' }]
              : [{ id: channel.channelId, snippet: { title: channel.displayName } }],
        }),
      )
    expect(await sendCallback(redirect, { state, code: 'example-code' })).toBe(200)
    expect(await login.result).toStrictEqual(
      data.error === null ? success(channel) : failure(data.error),
    )
    expect(login.showAuthorizationUrl).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledTimes(2)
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
      data.error === 'login-channel-unconfirmed' ? 0 : 1,
    )
    if (data.error !== null) {
      expect(store.write).toHaveBeenCalledTimes(data.error === 'unavailable' ? 1 : 0)
      expect(store.saved()).toStrictEqual(data.current)
    } else {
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

  it.each(
    caseRows(cases.preflight, {
      aborted: {
        initial: ready,
        abort: true,
        locked: false,
        path: undefined,
        error: 'login-aborted',
      },
      locked: { initial: ready, abort: false, locked: true, path: undefined, error: 'locked' },
      missingFile: {
        initial: null,
        abort: false,
        locked: false,
        path: undefined,
        error: 'client-file-required',
      },
      unexpectedFile: {
        initial: ready,
        abort: false,
        locked: false,
        path: 'unexpected.json',
        error: 'client-file-unexpected',
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.initial)
    if (data.locked) {
      store.readRecord.mockResolvedValueOnce(failure('locked'))
    }
    using listen = vi.spyOn(Server.prototype, 'listen')
    const showAuthorizationUrl = vi.fn<() => undefined>()
    expect(
      await runChannelLogin(store, {
        signal: data.abort ? AbortSignal.abort() : new AbortController().signal,
        showAuthorizationUrl,
        ...(data.path === undefined ? {} : { clientFilePath: data.path }),
      }),
    ).toStrictEqual(failure(data.error))
    expect(store.readRecord).toHaveBeenCalledTimes(data.abort ? 0 : 1)
    expect(listen).not.toHaveBeenCalled()
    expect(showAuthorizationUrl).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.stop, {
      denied: { action: 'deny', error: 'access-denied' },
      mismatch: { action: 'mismatch', error: 'state-mismatch' },
      aborted: { action: 'abort', error: 'login-aborted' },
      displayFailed: { action: 'throw', error: 'login-url-display-failed' },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(ready)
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
    expect(await login.result).toStrictEqual(failure(data.error))
    await expectPortReleased(redirect)
    expect(send).not.toHaveBeenCalled()
    expect(store.lockedRead).not.toHaveBeenCalled()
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
    expect(await login.result).toStrictEqual(failure('login-timeout'))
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
    expect(await Promise.all([first.result, second.result])).toStrictEqual([
      failure('login-aborted'),
      failure('login-aborted'),
    ])
    await Promise.all([expectPortReleased(firstRedirect), expectPortReleased(secondRedirect)])
    expect(send).not.toHaveBeenCalled()
  })
})
