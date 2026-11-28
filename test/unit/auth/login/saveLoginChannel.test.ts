import { describe, expect, it, vi } from 'vitest'

import type { LoginChannel } from '#src/auth/login/parseLoginChannel'
import { saveLoginChannel, type SaveLoginChannelInput } from '#src/auth/login/saveLoginChannel'
import type {
  ReadAuthStoreRecord,
  WithAuthStoreWriteLock,
  WriteAuthStoreRecord,
} from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { saveLoginChannelSuite } from '#test/cases/unit/auth/login/saveLoginChannel'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = saveLoginChannelSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const first = { channelId: 'channel-a', displayName: 'Example A', refreshToken: 'token-a' }
const second = { channelId: 'channel-b', displayName: 'Example B', refreshToken: 'token-b' }
const third = { channelId: 'channel-c', displayName: 'Example C', refreshToken: 'token-c' }
type ReadyState = Extract<AuthStoreState, { status: 'ready' }>
/**
 * Builds a ready store record containing the given channels.
 *
 * @param channels - Registered channels in storage order.
 * @param activeChannelId - Selected channel, defaulting to the first channel's ID or null when empty.
 * @returns Ready store fixture with the test client configuration.
 */
const ready = (
  channels: ReadyState['channels'],
  activeChannelId: string | null = channels[0]?.channelId ?? null,
): ReadyState => ({ version: 1, clientConfig, status: 'ready', channels, activeChannelId })
const both = ready([first, second])
const selectedSecond = ready([first, second], second.channelId)
const revoking: AuthStoreState = {
  version: 1,
  clientConfig,
  status: 'revoking',
  activeChannelId: null,
  pendingRefreshTokens: [first.refreshToken],
}
/**
 * Marks a refresh token as newly issued by the authorization server.
 *
 * @param value - Token to store.
 * @returns An issued token fixture.
 */
const issued = (value: string) => ({ source: 'issued' as const, value })
/**
 * Marks a previously stored refresh token as verified.
 *
 * @param value - Verified token to reuse.
 * @returns A verified existing token fixture.
 */
const verified = (value: string) => ({ source: 'verified-existing' as const, value })
/**
 * Builds input for saving a completed channel login.
 *
 * @param initialState - Record observed at the start of login, or null if absent.
 * @param channel - Channel returned by login. Defaults to the first fixture channel.
 * @param refreshToken - Resolved token, defaulting to the first channel's newly issued token.
 * @returns Complete saveLoginChannel input.
 */
const input = (
  initialState: AuthStoreState | null,
  channel: LoginChannel = first,
  refreshToken: SaveLoginChannelInput['refreshToken'] = issued(first.refreshToken),
): SaveLoginChannelInput => ({ initialState, clientConfig, channel, refreshToken })

/**
 * Creates an in-memory store for testing login writes.
 *
 * @param current - Initial stored state, or null for an empty store.
 * @returns Read and write spies, a simulated lock, and an accessor for saved state.
 */
const createStore = (current: AuthStoreState | null) => {
  let record = current === null ? null : JSON.stringify(current)
  const read = vi.fn<ReadAuthStoreRecord>(() => Promise.resolve(success(record)))
  const write = vi.fn<WriteAuthStoreRecord>((text) => {
    record = text
    return Promise.resolve(success(undefined))
  })
  /**
   * Runs the operation against the in-memory record.
   *
   * @param operation - Callback that reads or updates the record.
   * @returns The result of the callback.
   * @throws Propagates exceptions or rejections from the callback.
   */
  const lock: WithAuthStoreWriteLock = (operation) => operation(read, write)
  /**
   * Reads the most recently written test record.
   *
   * @returns The decoded JSON value or null if no record exists.
   * @throws A SyntaxError if the written record contains invalid JSON.
   */
  const saved = (): unknown => (record === null ? null : JSON.parse(record))
  return { lock, read, write, saved }
}

describe('saveLoginChannel', () => {
  it.each(caseRows(cases.firstRegistration, { missing: null, empty: ready([]) }))(
    '$name',
    async ({ data }) => {
      const store = createStore(data)
      const channel = { channelId: first.channelId, displayName: null }
      expect(
        await saveLoginChannel(store.lock, input(data, channel), new AbortController().signal),
      ).toStrictEqual(success(undefined))
      expect(store.saved()).toStrictEqual(ready([{ ...first, displayName: null }]))
      expect(store.write).toHaveBeenCalledTimes(1)
    },
  )

  it(caseTitle(cases.append), async () => {
    const store = createStore(selectedSecond)
    const login = input(both, third, issued(third.refreshToken))
    expect(await saveLoginChannel(store.lock, login, new AbortController().signal)).toStrictEqual(
      success(undefined),
    )
    expect(store.saved()).toStrictEqual(ready([first, second, third], second.channelId))
    expect(store.write).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.reauthorize, {
      rotate: {
        channel: { channelId: first.channelId, displayName: null },
        token: issued('replacement'),
        next: { ...first, refreshToken: 'replacement' },
      },
      rename: {
        channel: { channelId: first.channelId, displayName: 'New A' },
        token: verified(first.refreshToken),
        next: { ...first, displayName: 'New A' },
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(selectedSecond)
    const login = input(both, data.channel, data.token)
    expect(await saveLoginChannel(store.lock, login, new AbortController().signal)).toStrictEqual(
      success(undefined),
    )
    expect(store.saved()).toStrictEqual(ready([data.next, second], second.channelId))
    expect(store.write).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.unchanged, {
      issued: issued(first.refreshToken),
      verified: verified(first.refreshToken),
    }),
  )('$name', async ({ data }) => {
    const store = createStore(selectedSecond)
    const login = input(both, { channelId: first.channelId, displayName: null }, data)
    expect(await saveLoginChannel(store.lock, login, new AbortController().signal)).toStrictEqual(
      success(undefined),
    )
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(selectedSecond)
  })

  it.each(
    caseRows(cases.tokenMismatch, {
      unregistered: input(both, third, verified('unknown')),
      stale: input(both, first, verified('stale')),
      otherExisting: input(both, first, verified(second.refreshToken)),
      otherIssued: input(both, third, issued(first.refreshToken)),
    }),
  )('$name', async ({ data }) => {
    const store = createStore(both)
    expectAuthFailure(
      await saveLoginChannel(store.lock, data, new AbortController().signal),
      EN.AUTH_CHANNEL_TOKEN_MISMATCH,
      3211,
    )
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(both)
  })

  it.each(
    caseRows(cases.changed, {
      created: { login: input(null), current: ready([]) },
      removed: { login: input(both), current: null },
      addedChannel: { login: input(ready([first])), current: both },
      changedToken: {
        login: input(both),
        current: ready([first, { ...second, refreshToken: 'rotated' }]),
      },
      changedConfig: {
        login: { ...input(both), clientConfig: { ...clientConfig, clientSecret: 'new-secret' } },
        current: { ...both, clientConfig: { ...clientConfig, clientSecret: 'new-secret' } },
      },
      differentClient: {
        login: { ...input(both), clientConfig: { ...clientConfig, clientId: 'other-id' } },
        current: both,
      },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.current)
    expectAuthFailure(
      await saveLoginChannel(store.lock, data.login, new AbortController().signal),
      EN.AUTH_REGISTRATION_CHANGED,
      3210,
    )
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.current)
  })

  it.each(
    caseRows(cases.revoking, {
      initial: { initial: revoking, current: both },
      current: { initial: both, current: revoking },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(data.current)
    expectAuthFailure(
      await saveLoginChannel(store.lock, input(data.initial), new AbortController().signal),
      EN.AUTH_REVOCATION_IN_PROGRESS,
      3209,
    )
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.current)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const lock = vi.fn(() => {
      throw new Error('Unexpected write lock request')
    })
    expectAuthFailure(
      await saveLoginChannel(lock, input(null), AbortSignal.abort()),
      EN.AUTH_LOGIN_ABORTED,
      3208,
    )
    expect(lock).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.abortDuringRead), async () => {
    const controller = new AbortController()
    const store = createStore(both)
    store.read.mockImplementationOnce(() => {
      controller.abort()
      return Promise.resolve(success(JSON.stringify(both)))
    })
    expectAuthFailure(
      await saveLoginChannel(
        store.lock,
        input(both, third, issued(third.refreshToken)),
        controller.signal,
      ),
      EN.AUTH_LOGIN_ABORTED,
      3208,
    )
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(both)
  })

  it.each(
    caseRows(cases.readFailure, {
      locked: { record: failure(EN.AUTH_STORE_LOCKED), reason: undefined },
      invalidJson: { record: success('{'), reason: 'invalid-json' },
      invalidState: { record: success('{}'), reason: 'invalid-state' },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(null)
    store.read.mockResolvedValueOnce(data.record)
    const result = await saveLoginChannel(store.lock, input(null), new AbortController().signal)
    if (data.record.ok) {
      expectAuthFailure(result, EN.AUTH_STORE_RECORD_INVALID, 3207, { reason: data.reason })
    } else {
      expect(result).toBe(data.record)
    }
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.writeFailure), async () => {
    const store = createStore(both)
    const unavailable = failure(EN.AUTH_STORE_UNAVAILABLE)
    store.write.mockResolvedValueOnce(unavailable)
    expect(
      await saveLoginChannel(
        store.lock,
        input(both, third, issued(third.refreshToken)),
        new AbortController().signal,
      ),
    ).toBe(unavailable)
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(store.saved()).toStrictEqual(both)
  })
})
