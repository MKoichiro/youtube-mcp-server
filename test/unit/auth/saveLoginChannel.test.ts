import { describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import type { AuthStoreState } from '#src/auth/authStoreState'
import type { LoginChannel } from '#src/auth/parseLoginChannel'
import type { ReadAuthStoreRecord } from '#src/auth/readAuthStoreState'
import { saveLoginChannel, type SaveLoginChannelInput } from '#src/auth/saveLoginChannel'
import type { WithAuthStoreWriteLock, WriteAuthStoreRecord } from '#src/auth/updateAuthStoreState'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { saveLoginChannelSuite } from '#test/cases/unit/auth/saveLoginChannel'

const cases = saveLoginChannelSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const first = { channelId: 'channel-a', displayName: 'Example A', refreshToken: 'token-a' }
const second = { channelId: 'channel-b', displayName: 'Example B', refreshToken: 'token-b' }
const third = { channelId: 'channel-c', displayName: 'Example C', refreshToken: 'token-c' }
type ReadyState = Extract<AuthStoreState, { status: 'ready' }>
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
const issued = (value: string) => ({ source: 'issued' as const, value })
const verified = (value: string) => ({ source: 'verified-existing' as const, value })
const input = (
  initialState: AuthStoreState | null,
  channel: LoginChannel = first,
  refreshToken: SaveLoginChannelInput['refreshToken'] = issued(first.refreshToken),
): SaveLoginChannelInput => ({ initialState, clientConfig, channel, refreshToken })

const createStore = (current: AuthStoreState | null) => {
  let record = current === null ? null : JSON.stringify(current)
  const read = vi.fn<ReadAuthStoreRecord>(() => Promise.resolve(success(record)))
  const write = vi.fn<WriteAuthStoreRecord>((text) => {
    record = text
    return Promise.resolve(success(undefined))
  })
  const lock: WithAuthStoreWriteLock = (operation) => operation(read, write)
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
    expect(await saveLoginChannel(store.lock, data, new AbortController().signal)).toStrictEqual(
      failure('channel-token-mismatch'),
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
    expect(
      await saveLoginChannel(store.lock, data.login, new AbortController().signal),
    ).toStrictEqual(failure('registration-changed'))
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
    expect(
      await saveLoginChannel(store.lock, input(data.initial), new AbortController().signal),
    ).toStrictEqual(failure('revocation-in-progress'))
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(data.current)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const lock = vi.fn(() => {
      throw new Error('Unexpected write lock request')
    })
    expect(await saveLoginChannel(lock, input(null), AbortSignal.abort())).toStrictEqual(
      failure('login-aborted'),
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
    expect(
      await saveLoginChannel(
        store.lock,
        input(both, third, issued(third.refreshToken)),
        controller.signal,
      ),
    ).toStrictEqual(failure('login-aborted'))
    expect(store.write).not.toHaveBeenCalled()
    expect(store.saved()).toStrictEqual(both)
  })

  it.each(
    caseRows(cases.readFailure, {
      locked: { record: failure('locked' as const), reason: 'locked' },
      invalidJson: { record: success('{'), reason: 'invalid-json' },
      invalidState: { record: success('{}'), reason: 'invalid-state' },
    }),
  )('$name', async ({ data }) => {
    const store = createStore(null)
    store.read.mockResolvedValueOnce(data.record)
    expect(
      await saveLoginChannel(store.lock, input(null), new AbortController().signal),
    ).toStrictEqual(failure(data.reason))
    expect(store.write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.writeFailure), async () => {
    const store = createStore(both)
    store.write.mockResolvedValueOnce(failure('unavailable'))
    expect(
      await saveLoginChannel(
        store.lock,
        input(both, third, issued(third.refreshToken)),
        new AbortController().signal,
      ),
    ).toStrictEqual(failure('unavailable'))
    expect(store.write).toHaveBeenCalledTimes(1)
    expect(store.saved()).toStrictEqual(both)
  })
})
