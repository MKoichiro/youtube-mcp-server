import { describe, expect, expectTypeOf, it, vi } from 'vitest'

import type {
  ReadAuthStoreRecord,
  WithAuthStoreWriteLock,
  WriteAuthStoreRecord,
} from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { updateAuthStoreStateSuite } from '#test/cases/unit/auth/store/updateAuthStoreState'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = updateAuthStoreStateSuite.cases
const channel = { channelId: 'example-channel', displayName: null, refreshToken: 'example-token' }
const ready = {
  version: 1,
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  status: 'ready',
  activeChannelId: channel.channelId,
  channels: [channel],
} satisfies AuthStoreState
const revoking = {
  version: 1,
  clientConfig: ready.clientConfig,
  status: 'revoking',
  activeChannelId: null,
  pendingRefreshTokens: [channel.refreshToken],
} satisfies AuthStoreState

/**
 * Creates a store with a predetermined serialized record.
 *
 * @param record - Record returned by reads, or null if absent.
 * @returns Read and write spies and a lock that runs the supplied operation.
 */
const createStore = (record: string | null) => {
  const read = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(record))
  const write = vi.fn<WriteAuthStoreRecord>().mockResolvedValue(success(undefined))
  /**
   * Runs a test update with the configured read and write spies.
   *
   * @param operation - Update to execute while holding the simulated lock.
   * @returns The operation's result.
   * @throws Propagates errors from the operation.
   */
  const lock: WithAuthStoreWriteLock = (operation) => operation(read, write)
  return { read, write, lock }
}

describe('updateAuthStoreState', () => {
  it(caseTitle(cases.publicTypes), () => {
    expectTypeOf(updateAuthStoreState).toEqualTypeOf<
      (
        withWriteLock: WithAuthStoreWriteLock,
        change: (current: AuthStoreState | null) => Result<AuthStoreState | 'unchanged'>,
      ) => Promise<Result<void>>
    >()
  })

  it(caseTitle(cases.firstRecord), async () => {
    const store = createStore(null)
    const events: string[] = []
    let completeWrite!: () => void
    const pendingWrite = new Promise<void>((resolve) => {
      completeWrite = resolve
    })
    let reportStart!: () => void
    const started = new Promise<void>((resolve) => {
      reportStart = resolve
    })
    store.read.mockImplementation(() => {
      events.push('read')
      return Promise.resolve(success(null))
    })
    store.write.mockImplementation(async (text) => {
      expect(JSON.parse(text)).toStrictEqual(ready)
      events.push('write')
      reportStart()
      await pendingWrite
      events.push('saved')
      return success(undefined)
    })
    /**
     * Records the timing of lock acquisition and release around the update.
     *
     * @param operation - Update to run before recording release.
     * @returns The value returned by the update.
     * @throws Rejects with errors from the operation after recording release.
     */
    const lock: WithAuthStoreWriteLock = async (operation) => {
      events.push('acquire')
      try {
        return await operation(store.read, store.write)
      } finally {
        events.push('release')
      }
    }
    const updated = updateAuthStoreState(lock, (current) => {
      expect(current).toBeNull()
      events.push('change')
      return success(ready)
    })
    await started
    // Verify that the update waits for persistence without relying on timers.
    await Promise.resolve()
    expect(events).toStrictEqual(['acquire', 'read', 'change', 'write'])
    completeWrite()
    expect(await updated).toStrictEqual(success(undefined))
    expect(events).toStrictEqual(['acquire', 'read', 'change', 'write', 'saved', 'release'])
  })

  it(caseTitle(cases.latestState), async () => {
    const store = createStore(JSON.stringify(ready))
    /**
     * Simulates a competing revocation that wins the lock.
     *
     * @param operation - Update that must observe the new revoking state.
     * @returns The result of running the update against the newer record.
     * @throws Propagates errors from the operation.
     */
    const lock: WithAuthStoreWriteLock = (operation) => {
      // Start bulk disconnection from another update while the first operation waits for the lock.
      store.read.mockResolvedValue(success(JSON.stringify(revoking)))
      return operation(store.read, store.write)
    }
    const changed = failure(EN.AUTH_REGISTRATION_CHANGED)
    const outcome = await updateAuthStoreState(lock, (current) =>
      current?.status === 'ready' ? success(ready) : changed,
    )
    expect(outcome).toBe(changed)
    expect(store.read).toHaveBeenCalledTimes(1)
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.lockFailure), async () => {
    const unavailable = failure(EN.AUTH_STORE_UNAVAILABLE)
    /**
     * Simulates failure to acquire the write lock.
     *
     * @returns A promise containing the store-unavailable failure.
     */
    const lock: WithAuthStoreWriteLock = () => Promise.resolve(unavailable)
    const change = vi.fn(() => success(ready))
    expect(await updateAuthStoreState(lock, change)).toBe(unavailable)
    expect(change).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidCurrent, {
      locked: { record: failure(EN.AUTH_STORE_LOCKED), reason: undefined },
      malformed: { record: success(''), reason: 'invalid-json' },
      invalidState: { record: success('null'), reason: 'invalid-state' },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(null)
    store.read.mockResolvedValue(data.record)
    const change = vi.fn(() => success(ready))
    const result = await updateAuthStoreState(store.lock, change)
    if (data.record.ok) {
      expectAuthFailure(result, EN.AUTH_STORE_RECORD_INVALID, 3207, { reason: data.reason })
    } else {
      expect(result).toBe(data.record)
    }
    expect(change).not.toHaveBeenCalled()
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.unchanged), async () => {
    const store = createStore(JSON.stringify(ready))
    const change = vi.fn(() => success('unchanged' as const))
    expect(await updateAuthStoreState(store.lock, change)).toStrictEqual(success(undefined))
    expect(change).toHaveBeenCalledExactlyOnceWith(ready)
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidNext), async () => {
    const store = createStore(JSON.stringify(ready))
    /**
     * Produces a record whose selected channel is not registered.
     *
     * @returns A success result carrying the deliberately invalid record.
     */
    const change = () => success({ ...ready, activeChannelId: 'unknown-channel' })
    expectAuthFailure(
      await updateAuthStoreState(store.lock, change),
      EN.AUTH_STORE_RECORD_INVALID,
      3207,
      { reason: 'invalid-state' },
    )
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.writeFailure), async () => {
    const store = createStore(JSON.stringify(ready))
    const unavailable = failure(EN.AUTH_STORE_UNAVAILABLE)
    store.write.mockResolvedValue(unavailable)
    expect(await updateAuthStoreState(store.lock, () => success(revoking))).toBe(unavailable)
    expect(store.write).toHaveBeenCalledExactlyOnceWith(JSON.stringify(revoking))
  })

  it(caseTitle(cases.unexpectedException), async () => {
    const store = createStore(null)
    const problem = new Error('unexpected change failure')
    /**
     * Simulates an unexpected exception from a state update.
     *
     * @returns Never returns.
     * @throws The test error used to check propagation.
     */
    const change = () => {
      throw problem
    }
    await expect(updateAuthStoreState(store.lock, change)).rejects.toBe(problem)
    expect(store.write).not.toHaveBeenCalled()
  })
})
