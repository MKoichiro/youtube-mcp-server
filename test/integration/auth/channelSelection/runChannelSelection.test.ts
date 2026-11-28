import { describe, expect, it, vi } from 'vitest'

import {
  type ChannelSelectionOptions,
  runChannelSelection,
} from '#src/auth/channelSelection/runChannelSelection'
import type { ReadAuthStoreRecord, WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runChannelSelectionSuite } from '#test/cases/integration/auth/channelSelection/runChannelSelection'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = runChannelSelectionSuite.cases
const first = { channelId: 'channel-a', displayName: 'Shared', refreshToken: 'token-a' }
const chosen = { channelId: 'channel-b', displayName: 'Shared', refreshToken: 'token-b' }
const ready = {
  version: 1,
  status: 'ready',
  activeChannelId: first.channelId,
  channels: [first, chosen],
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
} satisfies AuthStoreState
const empty = { ...ready, activeChannelId: null, channels: [] }
const revoking = {
  version: 1,
  status: 'revoking',
  activeChannelId: null,
  clientConfig: ready.clientConfig,
  pendingRefreshTokens: [chosen.refreshToken],
} satisfies AuthStoreState

/**
 * Set up store reads before and during channel selection.
 *
 * @param initial - First read result. Defaults to the ready state. Pass `null` to simulate no record.
 * @returns A store with independently configurable read, locked read and write mocks.
 */
const createStore = (initial: AuthStoreState | null = ready) => {
  const readRecord = vi
    .fn<ReadAuthStoreRecord>()
    .mockResolvedValue(success(initial === null ? null : JSON.stringify(initial)))
  const lockedRead = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(JSON.stringify(ready)))
  const write = vi.fn<WriteAuthStoreRecord>().mockResolvedValue(success(undefined))
  const withWriteLock = mockAuthStoreWriteLock((operation) => operation(lockedRead, write))
  return { readRecord, withWriteLock, lockedRead, write }
}

/**
 * Create the terminal selection mock.
 *
 * @returns A chooser that resolves with the selected fixture channel ID.
 */
const createChooser = () =>
  vi.fn<ChannelSelectionOptions['chooseChannel']>().mockResolvedValue(success(chosen.channelId))

describe('runChannelSelection', () => {
  it(caseTitle(cases.switch), async () => {
    const store = createStore()
    const controller = new AbortController()
    const latest = { ...ready, channels: [first, { ...chosen, refreshToken: 'renewed-token' }] }
    const chooseChannel = createChooser().mockImplementation((choices, signal) => {
      expect(choices).toStrictEqual([
        { channelId: first.channelId, displayName: first.displayName, isActive: true },
        { channelId: chosen.channelId, displayName: chosen.displayName, isActive: false },
      ])
      expect(signal).toBe(controller.signal)
      expect(store.readRecord).toHaveBeenCalledTimes(1)
      expect(store.withWriteLock).not.toHaveBeenCalled()
      store.lockedRead.mockResolvedValue(success(JSON.stringify(latest)))
      return Promise.resolve(success(chosen.channelId))
    })
    const result = await runChannelSelection(store, { chooseChannel, signal: controller.signal })
    expect(result).toStrictEqual(success(chosen.channelId))
    expect(chooseChannel).toHaveBeenCalledTimes(1)
    expect(store.withWriteLock).toHaveBeenCalledTimes(1)
    expect(store.lockedRead).toHaveBeenCalledTimes(1)
    expect(store.write).toHaveBeenCalledTimes(1)
    const [text] = store.write.mock.calls[0]!
    expect(JSON.parse(text)).toStrictEqual({ ...latest, activeChannelId: chosen.channelId })
  })

  it.each(
    caseRows(cases.initialState, {
      firstLogin: { state: null, loginCommand: 'auth login --client-file <path>' },
      savedConfig: { state: empty, loginCommand: 'auth login' },
      revoking: { state: revoking, loginCommand: null },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.state)
    const chooseChannel = createChooser()
    const result = await runChannelSelection(store, {
      chooseChannel,
      signal: new AbortController().signal,
    })
    if (data.loginCommand === null) {
      expectAuthFailure(result, EN.AUTH_REVOCATION_IN_PROGRESS, 3209)
    } else {
      expectAuthFailure(result, EN.AUTH_CONNECTION_REQUIRED, 3201, {
        loginCommand: data.loginCommand,
      })
    }
    expect(chooseChannel).not.toHaveBeenCalled()
    expect(store.withWriteLock).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.race, {
      removed: {
        latest: { ...ready, channels: [first] },
        error: EN.AUTH_REGISTRATION_CHANGED,
        code: 3210,
      },
      revoking: { latest: revoking, error: EN.AUTH_REVOCATION_IN_PROGRESS, code: 3209 },
    }),
  )('$name', async ({ data }) => {
    const store = createStore()
    store.lockedRead.mockResolvedValue(success(JSON.stringify(data.latest)))
    const chooseChannel = createChooser()
    const result = await runChannelSelection(store, {
      chooseChannel,
      signal: new AbortController().signal,
    })
    expectAuthFailure(result, data.error, data.code)
    expect(chooseChannel).toHaveBeenCalledTimes(1)
    expect(store.lockedRead).toHaveBeenCalledTimes(1)
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.outsideChoices), async () => {
    const store = createStore()
    const third = { ...first, channelId: 'hidden-channel', refreshToken: 'token-c' }
    store.lockedRead.mockResolvedValue(
      success(JSON.stringify({ ...ready, channels: [...ready.channels, third] })),
    )
    const chooseChannel = createChooser().mockResolvedValue(success(third.channelId))
    await expect(
      runChannelSelection(store, { chooseChannel, signal: new AbortController().signal }),
    ).rejects.toStrictEqual(
      new RangeError('Expected the selected channel ID to be one of the displayed choices.'),
    )
    expect(store.withWriteLock).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.abort, {
      beforeRead: 'beforeRead',
      duringRead: 'duringRead',
      afterChoice: 'afterChoice',
    } as const),
  )('$name', async ({ data }) => {
    const store = createStore()
    const chooseChannel = createChooser()
    const controller = new AbortController()
    if (data === 'beforeRead') {
      controller.abort()
    } else if (data === 'duringRead') {
      store.readRecord.mockImplementation(() => {
        controller.abort()
        return Promise.resolve(success(JSON.stringify(ready)))
      })
    } else {
      chooseChannel.mockImplementation(() => {
        controller.abort()
        return Promise.resolve(success(chosen.channelId))
      })
    }
    const result = await runChannelSelection(store, { chooseChannel, signal: controller.signal })
    expectAuthFailure(result, EN.AUTH_CHANNEL_SELECTION_ABORTED, 3230)
    expect(store.readRecord).toHaveBeenCalledTimes(data === 'beforeRead' ? 0 : 1)
    expect(chooseChannel).toHaveBeenCalledTimes(data === 'afterChoice' ? 1 : 0)
    expect(store.withWriteLock).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pendingInput), async () => {
    const store = createStore()
    const controller = new AbortController()
    const problem = failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
    const chooseChannel = createChooser().mockImplementation(
      (_choices, signal) =>
        new Promise<Result<string>>((resolve) => {
          expect(signal).toBe(controller.signal)
          expect(store.withWriteLock).not.toHaveBeenCalled()
          signal.addEventListener('abort', () => resolve(problem), { once: true })
          queueMicrotask(() => controller.abort())
        }),
    )
    const result = await runChannelSelection(store, { chooseChannel, signal: controller.signal })
    expect(result).toBe(problem)
    expect(store.withWriteLock).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.storeFailure, { read: 'read', write: 'write' } as const))(
    '$name',
    async ({ data }) => {
      const store = createStore()
      const chooseChannel = createChooser()
      const problem = failure(data === 'read' ? EN.AUTH_STORE_LOCKED : EN.AUTH_STORE_UNAVAILABLE)
      if (data === 'read') {
        store.readRecord.mockResolvedValue(problem)
      } else {
        store.write.mockResolvedValue(problem)
      }
      const result = await runChannelSelection(store, {
        chooseChannel,
        signal: new AbortController().signal,
      })
      expect(result).toBe(problem)
      expect(chooseChannel).toHaveBeenCalledTimes(data === 'read' ? 0 : 1)
      expect(store.write).toHaveBeenCalledTimes(data === 'read' ? 0 : 1)
    },
  )
})
