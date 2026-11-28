import { describe, expect, it, vi } from 'vitest'

import { saveActiveChannel } from '#src/auth/channelSelection/saveActiveChannel'
import type { ReadAuthStoreRecord, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { saveActiveChannelSuite } from '#test/cases/unit/auth/channelSelection/saveActiveChannel'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = saveActiveChannelSuite.cases
const first = { channelId: 'channel-a', displayName: 'Shared', refreshToken: 'token-a' }
const chosen = { channelId: 'channel-b', displayName: 'Shared', refreshToken: 'token-b' }
const ready = {
  version: 1,
  status: 'ready',
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  channels: [first, chosen],
  activeChannelId: first.channelId,
} satisfies AuthStoreState

/**
 * Creates a mock store for channel selection.
 *
 * @param state - State returned by reads, or null for an empty store.
 * @returns Mock read, write, and lock operations.
 */
const createStore = (state: AuthStoreState | null) => {
  const read = vi
    .fn<ReadAuthStoreRecord>()
    .mockResolvedValue(success(state === null ? null : JSON.stringify(state)))
  const write = vi.fn<WriteAuthStoreRecord>().mockResolvedValue(success(undefined))
  const lock = mockAuthStoreWriteLock((operation) => operation(read, write))
  return { read, write, lock }
}

describe('saveActiveChannel', () => {
  it(caseTitle(cases.switch), async () => {
    const store = createStore(ready)
    const latest = { ...ready, channels: [first, { ...chosen, refreshToken: 'renewed-token' }] }
    store.lock.mockImplementation((operation) => {
      store.read.mockResolvedValue(success(JSON.stringify(latest)))
      return operation(store.read, store.write)
    })
    const result = await saveActiveChannel(
      store.lock,
      chosen.channelId,
      new AbortController().signal,
    )
    expect(result).toStrictEqual(success(undefined))
    expect(store.lock).toHaveBeenCalledTimes(1)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledTimes(1)
    const [text] = store.write.mock.calls[0]!
    expect(JSON.parse(text)).toStrictEqual({ ...latest, activeChannelId: chosen.channelId })
  })

  it(caseTitle(cases.alreadyActive), async () => {
    const store = createStore(ready)
    expect(
      await saveActiveChannel(store.lock, first.channelId, new AbortController().signal),
    ).toStrictEqual(success(undefined))
    expect(store.read).toHaveBeenCalledTimes(1)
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
  )('$name', async ({ data: { state, loginCommand } }) => {
    const store = createStore(state)
    const result = await saveActiveChannel(
      store.lock,
      chosen.channelId,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_CONNECTION_REQUIRED, 3201, { loginCommand })
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.revoking), async () => {
    const store = createStore({
      version: 1,
      clientConfig: ready.clientConfig,
      status: 'revoking',
      activeChannelId: null,
      pendingRefreshTokens: [chosen.refreshToken],
    })
    const result = await saveActiveChannel(
      store.lock,
      chosen.channelId,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_REVOCATION_IN_PROGRESS, 3209)
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.removed), async () => {
    const store = createStore({ ...ready, channels: [first] })
    const result = await saveActiveChannel(
      store.lock,
      chosen.channelId,
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.AUTH_REGISTRATION_CHANGED, 3210)
    expect(store.write).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.interrupted, { beforeLock: 'before', duringRead: 'during' }))(
    '$name',
    async ({ data }) => {
      const store = createStore(ready)
      const controller = new AbortController()
      if (data === 'before') {
        controller.abort()
      } else {
        store.read.mockImplementation(() => {
          controller.abort()
          return Promise.resolve(success(JSON.stringify(ready)))
        })
      }
      const result = await saveActiveChannel(store.lock, chosen.channelId, controller.signal)
      expectAuthFailure(result, EN.AUTH_CHANNEL_SELECTION_ABORTED, 3230)
      expect(store.lock).toHaveBeenCalledTimes(data === 'before' ? 0 : 1)
      expect(store.read).toHaveBeenCalledTimes(data === 'before' ? 0 : 1)
      expect(store.write).not.toHaveBeenCalled()
    },
  )

  it.each(caseRows(cases.storeFailure, { lock: 'lock', read: 'read', write: 'write' } as const))(
    '$name',
    async ({ data }) => {
      const store = createStore(ready)
      const problem = failure(data === 'read' ? EN.AUTH_STORE_LOCKED : EN.AUTH_STORE_UNAVAILABLE)
      store[data].mockResolvedValue(problem)
      const result = await saveActiveChannel(
        store.lock,
        chosen.channelId,
        new AbortController().signal,
      )
      expect(result).toBe(problem)
      expect(store.read).toHaveBeenCalledTimes(data === 'lock' ? 0 : 1)
      expect(store.write).toHaveBeenCalledTimes(data === 'write' ? 1 : 0)
    },
  )
})
