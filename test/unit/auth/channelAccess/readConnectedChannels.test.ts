import { describe, expect, it, vi } from 'vitest'

import { readConnectedChannels } from '#src/auth/channelAccess/readConnectedChannels'
import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readConnectedChannelsSuite } from '#test/cases/unit/auth/channelAccess/readConnectedChannels'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = readConnectedChannelsSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const first = { channelId: 'channel-b', displayName: 'Saved name', refreshToken: 'example-token-b' }
const second = {
  channelId: 'channel-a',
  displayName: 'Saved name',
  refreshToken: 'example-token-a',
}
const ready = {
  version: 1,
  status: 'ready',
  clientConfig,
  channels: [first, second],
  activeChannelId: second.channelId,
} satisfies AuthStoreState

describe('readConnectedChannels', () => {
  it(caseTitle(cases.registrationOrder), async () => {
    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValueOnce(success(JSON.stringify(ready)))
      .mockResolvedValueOnce(
        success(JSON.stringify({ ...ready, activeChannelId: first.channelId })),
      )
    const channelIds = [first.channelId, second.channelId]

    expect(await readConnectedChannels(readRecord)).toStrictEqual(
      success({ channelIds, activeChannelId: second.channelId }),
    )
    expect(await readConnectedChannels(readRecord)).toStrictEqual(
      success({ channelIds, activeChannelId: first.channelId }),
    )
    expect(readRecord).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.noRegistration, {
      missing: null,
      empty: JSON.stringify({ ...ready, channels: [], activeChannelId: null }),
    }),
  )('$name', async ({ data }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(data))
    expect(await readConnectedChannels(readRecord)).toStrictEqual(
      success({ channelIds: [], activeChannelId: null }),
    )
  })

  it(caseTitle(cases.revoking), async () => {
    const state = {
      version: 1,
      status: 'revoking',
      clientConfig,
      activeChannelId: null,
      pendingRefreshTokens: [first.refreshToken, second.refreshToken],
    } satisfies AuthStoreState

    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValue(success(JSON.stringify(state)))
    const result = await readConnectedChannels(readRecord)
    expectAuthFailure(result, EN.AUTH_REVOCATION_IN_PROGRESS, 3209)
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.storeFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(data)
    expect(await readConnectedChannels(readRecord)).toBe(data)
  })

  it.each(
    caseRows(cases.invalidRecord, {
      syntax: { text: '{', reason: 'invalid-json' },
      unknownChannel: {
        text: JSON.stringify({ ...ready, activeChannelId: 'unregistered' }),
        reason: 'invalid-state',
      },
      duplicate: {
        text: JSON.stringify({ ...ready, channels: [second, second] }),
        reason: 'invalid-state',
      },
    }),
  )('$name', async ({ data: { text, reason } }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(text))
    const result = await readConnectedChannels(readRecord)
    expectAuthFailure(result, EN.AUTH_STORE_RECORD_INVALID, 3207, { reason })
    expect(result).not.toHaveProperty('data')
  })
})
