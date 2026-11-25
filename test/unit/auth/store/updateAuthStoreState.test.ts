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

const createStore = (record: string | null) => {
  const read = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(record))
  const write = vi.fn<WriteAuthStoreRecord>().mockResolvedValue(success(undefined))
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
    // 更新結果が書き込みの完了を待つことを，タイマーを使わずに確認する．
    await Promise.resolve()
    expect(events).toStrictEqual(['acquire', 'read', 'change', 'write'])
    completeWrite()
    expect(await updated).toStrictEqual(success(undefined))
    expect(events).toStrictEqual(['acquire', 'read', 'change', 'write', 'saved', 'release'])
  })

  it(caseTitle(cases.latestState), async () => {
    const store = createStore(JSON.stringify(ready))
    const lock: WithAuthStoreWriteLock = (operation) => {
      // ロック取得待ちの間に，別の更新処理が一括解除を開始した状況を再現する．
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
    const change = () => {
      throw problem
    }
    await expect(updateAuthStoreState(store.lock, change)).rejects.toBe(problem)
    expect(store.write).not.toHaveBeenCalled()
  })
})
