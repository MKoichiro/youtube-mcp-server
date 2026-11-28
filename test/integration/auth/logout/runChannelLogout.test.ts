import { gaxios } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { runChannelLogout } from '#src/auth/logout/runChannelLogout'
import type { ReadAuthStoreRecord, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runChannelLogoutSuite } from '#test/cases/integration/auth/logout/runChannelLogout'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = runChannelLogoutSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
/**
 * Build the ready state for a logout scenario.
 *
 * @param tokens - Refresh tokens in registration order.
 * @returns A ready record with the first channel selected, or an empty record for no tokens.
 */
const ready = (...tokens: string[]): AuthStoreState => ({
  version: 1,
  clientConfig,
  status: 'ready',
  activeChannelId: tokens.length ? 'channel-0' : null,
  channels: tokens.map((refreshToken, index) => ({
    channelId: `channel-${index}`,
    displayName: null,
    refreshToken,
  })),
})
/**
 * Build the revoking state used to resume logout.
 *
 * @param tokens - Tokens still awaiting confirmation from Google.
 * @returns A revoking record with no active channel.
 */
const pending = (...tokens: string[]): AuthStoreState => ({
  version: 1,
  clientConfig,
  status: 'revoking',
  activeChannelId: null,
  pendingRefreshTokens: tokens,
})

const send = vi.fn<typeof fetch>()
beforeEach(() => {
  const previous = gaxios.instance.defaults
  send.mockReset()
  gaxios.instance.defaults = { ...previous, fetchImplementation: send }
  return () => {
    gaxios.instance.defaults = previous
  }
})

type LockOperations = { reads: number; requests: string[]; writes: unknown[] }

/**
 * Create a mutable store and track revocation requests under each write lock.
 *
 * @param initial - Starting state, or `null` if the record is absent.
 * @returns The store, read and write spies, response controls, saved state and logout runner.
 */
const createEnvironment = (initial: AuthStoreState | null) => {
  let record = initial === null ? null : JSON.stringify(initial)
  const read = vi.fn<ReadAuthStoreRecord>(() => Promise.resolve(success(record)))
  const write = vi.fn<WriteAuthStoreRecord>((text) => {
    record = text
    return Promise.resolve(success(undefined))
  })

  const locks: LockOperations[] = []
  let active: LockOperations | undefined
  let queue = Promise.resolve()
  const withWriteLock = mockAuthStoreWriteLock((operation) => {
    const completed = queue.then(async () => {
      const lock: LockOperations = { reads: 0, requests: [], writes: [] }
      locks.push(lock)
      active = lock
      try {
        return await operation(
          () => {
            expect(active).toBe(lock)
            lock.reads++
            return read()
          },
          (text) => {
            expect(active).toBe(lock)
            lock.writes.push(JSON.parse(text))
            return write(text)
          },
        )
      } finally {
        active = undefined
      }
    })
    queue = completed.then(
      () => {},
      () => {},
    )
    return completed
  })
  const store = { readRecord: vi.fn<ReadAuthStoreRecord>(), withWriteLock }
  const respond = vi.fn<() => Promise<Response>>(() => Promise.resolve(new Response(null)))
  send.mockImplementation((_url, options) => {
    if (!active || !(options?.body instanceof URLSearchParams)) {
      throw new Error('Expected a locked revocation request with a form body.')
    }
    const token = options.body.get('token')
    if (token === null) {
      throw new Error('Expected a token in the revocation request.')
    }
    active.requests.push(token)
    return respond()
  })
  /**
   * @returns The decoded record after the most recent write, or `null` if absent.
   */
  const saved = (): unknown => (record === null ? null : JSON.parse(record))
  /**
   * Run logout against the fixture store.
   *
   * @param signal - Logout cancellation signal. Defaults to a fresh signal.
   * @returns The result of revoking and saving the pending tokens.
   */
  const run = (signal = new AbortController().signal) => runChannelLogout(store, signal)
  /**
   * @returns All captured revocation requests in lock acquisition order.
   */
  const requests = () => locks.flatMap((lock) => lock.requests)
  return { store, read, write, respond, saved, locks, requests, run }
}

describe('runChannelLogout', () => {
  it(caseTitle(cases.complete), async () => {
    const env = createEnvironment(ready('token-a', 'token-b', 'token-a'))
    const atRequest: unknown[] = []
    env.respond.mockImplementation(() => {
      atRequest.push(env.saved())
      return Promise.resolve(new Response(null))
    })
    expect(await env.run()).toStrictEqual(success(undefined))
    expect(atRequest).toStrictEqual([pending('token-a', 'token-b'), pending('token-b')])
    expect(env.locks).toStrictEqual([
      { reads: 1, requests: [], writes: [pending('token-a', 'token-b')] },
      { reads: 1, requests: ['token-a'], writes: [pending('token-b')] },
      { reads: 1, requests: ['token-b'], writes: [ready()] },
    ])
    expect(env.saved()).toStrictEqual(ready())
    expect(env.store.readRecord).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.empty, { absent: null, settings: ready() }))('$name', async ({ data }) => {
    const env = createEnvironment(data)
    expect(await env.run()).toStrictEqual(success(undefined))
    expect(send).not.toHaveBeenCalled()
    expect(env.write).not.toHaveBeenCalled()
    expect(env.saved()).toStrictEqual(data)
  })

  it(caseTitle(cases.resume), async () => {
    const env = createEnvironment(pending('token-a', 'token-b'))
    env.respond
      .mockResolvedValueOnce(new Response(null))
      .mockRejectedValueOnce(new Error('offline'))
    expectAuthFailure(await env.run(), EN.AUTH_REVOCATION_UNCONFIRMED, 3231, {
      reason: 'request-failed',
    })
    expect(env.saved()).toStrictEqual(pending('token-b'))
    expect(await env.run()).toStrictEqual(success(undefined))
    expect(env.requests()).toStrictEqual(['token-a', 'token-b', 'token-b'])
    expect(env.saved()).toStrictEqual(ready())
  })

  it(caseTitle(cases.saveFailure), async () => {
    const env = createEnvironment(pending('token-a', 'token-b'))
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    env.write.mockResolvedValueOnce(problem)
    expect(await env.run()).toBe(problem)
    expect(env.requests()).toStrictEqual(['token-a'])
    expect(env.saved()).toStrictEqual(pending('token-a', 'token-b'))

    env.respond.mockResolvedValueOnce(Response.json({ error: 'invalid_token' }, { status: 400 }))
    expect(await env.run()).toStrictEqual(success(undefined))
    expect(env.requests()).toStrictEqual(['token-a', 'token-a', 'token-b'])
    expect(env.saved()).toStrictEqual(ready())
  })

  it(caseTitle(cases.startFailure), async () => {
    const initial = ready('token-a')
    const env = createEnvironment(initial)
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    env.write.mockResolvedValueOnce(problem)
    expect(await env.run()).toBe(problem)
    expect(env.saved()).toStrictEqual(initial)
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.readFailure), async () => {
    const state = pending('token-a')
    const env = createEnvironment(state)
    const problem = failure(EN.AUTH_STORE_LOCKED)
    env.read.mockResolvedValueOnce(success(JSON.stringify(state))).mockResolvedValueOnce(problem)
    expect(await env.run()).toBe(problem)
    expect(env.write).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.waitAbort), async () => {
    const env = createEnvironment(ready('token-a'))
    const controller = new AbortController()
    const lock = env.store.withWriteLock.getMockImplementation()!
    env.store.withWriteLock.mockImplementationOnce(lock).mockImplementationOnce((operation) =>
      lock((read, write) => {
        controller.abort()
        return operation(read, write)
      }),
    )
    expectAuthFailure(await env.run(controller.signal), EN.AUTH_LOGOUT_ABORTED, 3232)
    expect(env.saved()).toStrictEqual(pending('token-a'))
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.confirmedAbort, {
      remaining: { tokens: ['token-a', 'token-b'], finished: false },
      last: { tokens: ['token-a', 'token-a'], finished: true },
    }),
  )('$name', async ({ data }) => {
    const env = createEnvironment(pending(...data.tokens))
    const controller = new AbortController()
    env.respond.mockImplementationOnce(() => {
      controller.abort()
      return Promise.resolve(new Response(null))
    })
    const result = await env.run(controller.signal)
    if (data.finished) {
      expect(result).toStrictEqual(success(undefined))
    } else {
      expectAuthFailure(result, EN.AUTH_LOGOUT_ABORTED, 3232)
    }
    expect(env.requests()).toStrictEqual(['token-a'])
    expect(env.saved()).toStrictEqual(data.finished ? ready() : pending('token-b'))
  })

  it(caseTitle(cases.concurrent), async () => {
    const env = createEnvironment(ready('token-a', 'token-b'))
    const results = await Promise.all([env.run(), env.run()])
    expect(results).toStrictEqual([success(undefined), success(undefined)])
    expect(env.requests()).toStrictEqual(['token-a', 'token-b'])
    expect(env.saved()).toStrictEqual(ready())
  })

  it(caseTitle(cases.newLogin), async () => {
    const env = createEnvironment(ready('token-a'))
    const newLogin = ready('new-token')
    // The second terminal disconnects and registers again just after the first saves the suspension and unlocks.
    const olderLock = mockAuthStoreWriteLock(env.store.withWriteLock)
    olderLock.mockImplementationOnce(async (operation) => {
      const started = await env.store.withWriteLock(operation)
      expect(await env.run()).toStrictEqual(success(undefined))
      expect(env.saved()).toStrictEqual(ready())
      await env.store.withWriteLock((_read, write) => write(JSON.stringify(newLogin)))
      return started
    })
    const olderStore = { ...env.store, withWriteLock: olderLock }
    expect(await runChannelLogout(olderStore, new AbortController().signal)).toStrictEqual(
      success(undefined),
    )
    expect(env.requests()).toStrictEqual(['token-a'])
    expect(env.saved()).toStrictEqual(newLogin)
  })
})
