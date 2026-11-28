import { describe, expect, it, vi } from 'vitest'

import { beginChannelRevocation } from '#src/auth/logout/beginChannelRevocation'
import type { ReadAuthStoreRecord, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { beginChannelRevocationSuite } from '#test/cases/unit/auth/logout/beginChannelRevocation'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = beginChannelRevocationSuite.cases
const first = { channelId: 'channel-a', displayName: 'First', refreshToken: 'token-a' }
const second = { channelId: 'channel-b', displayName: null, refreshToken: 'token-b' }
const ready = {
  version: 1,
  status: 'ready',
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  channels: [first, second],
  activeChannelId: second.channelId,
} satisfies AuthStoreState

/**
 * Creates an in-memory store for testing the transition to revocation.
 *
 * @param state - Initial stored state, or null when absent.
 * @returns Read, write, and lock spies and an accessor for the saved record.
 */
const createStore = (state: AuthStoreState | null) => {
  let record = state === null ? null : JSON.stringify(state)
  const read = vi.fn<ReadAuthStoreRecord>(() => Promise.resolve(success(record)))
  const write = vi.fn<WriteAuthStoreRecord>((text) => {
    record = text
    return Promise.resolve(success(undefined))
  })
  const lock = mockAuthStoreWriteLock((operation) => operation(read, write))
  /**
   * Decodes the current test record after a revocation attempt.
   *
   * @returns The saved JSON value, or null if absent.
   * @throws A SyntaxError if the written record contains invalid JSON.
   */
  const saved = (): unknown => (record === null ? null : JSON.parse(record))
  return { lock, read, write, saved }
}

describe('beginChannelRevocation', () => {
  it(caseTitle(cases.start), async () => {
    const store = createStore(ready)
    const latest = {
      ...ready,
      channels: [
        first,
        { ...second, refreshToken: 'renewed-token' },
        { ...first, channelId: 'channel-c' },
      ],
    }
    store.lock.mockImplementation((operation) => {
      store.read.mockResolvedValueOnce(success(JSON.stringify(latest)))
      return operation(store.read, store.write)
    })

    expect(await beginChannelRevocation(store.lock)).toStrictEqual(success(undefined))
    expect(store.lock).toHaveBeenCalledTimes(1)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(store.saved()).toStrictEqual({
      version: 1,
      status: 'revoking',
      clientConfig: ready.clientConfig,
      activeChannelId: null,
      pendingRefreshTokens: [first.refreshToken, 'renewed-token'],
    })
  })

  it.each(
    caseRows(cases.unchanged, {
      missing: null,
      empty: { ...ready, channels: [], activeChannelId: null },
      revoking: {
        version: 1,
        status: 'revoking',
        clientConfig: ready.clientConfig,
        activeChannelId: null,
        pendingRefreshTokens: [second.refreshToken],
      },
    } satisfies Record<string, AuthStoreState | null>),
  )('$name', async ({ data }) => {
    const store = createStore(data)
    expect(await beginChannelRevocation(store.lock)).toStrictEqual(success(undefined))
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data)
  })

  it(caseTitle(cases.repeated), async () => {
    const store = createStore(ready)
    expect(await beginChannelRevocation(store.lock)).toStrictEqual(success(undefined))
    const pending = store.saved()
    expect(await beginChannelRevocation(store.lock)).toStrictEqual(success(undefined))
    expect(store.lock).toHaveBeenCalledTimes(2)
    expect(store.read).toHaveBeenCalledTimes(2)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(store.saved()).toStrictEqual(pending)
  })

  it(caseTitle(cases.abortedBeforeStart), async () => {
    const store = createStore(ready)
    const result = await beginChannelRevocation(store.lock, AbortSignal.abort('example reason'))

    expectAuthFailure(result, EN.AUTH_LOGOUT_ABORTED, 3232)
    expect(store.lock).not.toHaveBeenCalled()
    expect(store.read).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(ready)
  })

  it.each(caseRows(cases.abortedWhileWaiting, { lock: 'lock', read: 'read' } as const))(
    '$name',
    async ({ data }) => {
      const controller = new AbortController()
      const store = createStore(ready)
      let resume!: () => void
      const paused = new Promise<void>((resolve) => {
        resume = resolve
      })
      if (data === 'lock') {
        store.lock.mockImplementation(async (operation) => {
          await paused
          return operation(store.read, store.write)
        })
      } else {
        store.read.mockImplementation(async () => {
          await paused
          return success(JSON.stringify(ready))
        })
      }

      const result = beginChannelRevocation(store.lock, controller.signal)
      expect(store.lock).toHaveBeenCalledTimes(1)
      expect(store.read).toHaveBeenCalledTimes(data === 'lock' ? 0 : 1)
      controller.abort('example reason')
      resume()

      expectAuthFailure(await result, EN.AUTH_LOGOUT_ABORTED, 3232)
      expect(store.write).not.toHaveBeenCalled()
      expect(store.saved()).toStrictEqual(ready)
    },
  )

  it.each(caseRows(cases.storeFailure, { lock: 'lock', read: 'read', write: 'write' } as const))(
    '$name',
    async ({ data }) => {
      const store = createStore(ready)
      const problem = failure(data === 'read' ? EN.AUTH_STORE_LOCKED : EN.AUTH_STORE_UNAVAILABLE)
      store[data].mockResolvedValue(problem)
      expect(await beginChannelRevocation(store.lock)).toBe(problem)
      expect(store.read).toHaveBeenCalledTimes(data === 'lock' ? 0 : 1)
      expect(store.write).toHaveBeenCalledTimes(data === 'write' ? 1 : 0)
      expect(store.saved()).toStrictEqual(ready)
    },
  )
})
