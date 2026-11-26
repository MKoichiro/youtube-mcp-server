import { describe, expect, it, vi } from 'vitest'

import { readActiveChannelAuthorization } from '#src/auth/channelAccess/readActiveChannelAuthorization'
import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readActiveChannelAuthorizationSuite } from '#test/cases/unit/auth/channelAccess/readActiveChannelAuthorization'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = readActiveChannelAuthorizationSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const first = { channelId: 'channel-a', displayName: 'First', refreshToken: 'example-token-a' }
const second = { channelId: 'channel-b', displayName: null, refreshToken: 'example-token-b' }
const ready = {
  version: 1,
  status: 'ready',
  clientConfig,
  channels: [first, second],
  activeChannelId: second.channelId,
} satisfies AuthStoreState

describe('readActiveChannelAuthorization', () => {
  it(caseTitle(cases.changeSelection), async () => {
    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValueOnce(success(JSON.stringify(ready)))
      .mockResolvedValueOnce(
        success(JSON.stringify({ ...ready, activeChannelId: first.channelId })),
      )

    expect(await readActiveChannelAuthorization(readRecord)).toStrictEqual(
      success({ channelId: second.channelId, clientConfig, refreshToken: second.refreshToken }),
    )
    expect(await readActiveChannelAuthorization(readRecord)).toStrictEqual(
      success({ channelId: first.channelId, clientConfig, refreshToken: first.refreshToken }),
    )
    expect(readRecord).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.replaceToken), async () => {
    const replacement = { ...second, refreshToken: 'replacement-token' }
    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValueOnce(success(JSON.stringify(ready)))
      .mockResolvedValueOnce(success(JSON.stringify({ ...ready, channels: [first, replacement] })))

    expect(await readActiveChannelAuthorization(readRecord)).toStrictEqual(
      success({ channelId: second.channelId, clientConfig, refreshToken: second.refreshToken }),
    )
    expect(await readActiveChannelAuthorization(readRecord)).toStrictEqual(
      success({
        channelId: second.channelId,
        clientConfig,
        refreshToken: replacement.refreshToken,
      }),
    )
    expect(readRecord).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.noRegistration, {
      missing: { text: null, loginCommand: 'auth login --client-file <path>' },
      empty: {
        text: JSON.stringify({ ...ready, channels: [], activeChannelId: null }),
        loginCommand: 'auth login',
      },
    }),
  )('$name', async ({ data: { text, loginCommand } }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(text))
    const result = await readActiveChannelAuthorization(readRecord)
    expectAuthFailure(result, EN.AUTH_CONNECTION_REQUIRED, 3201, { loginCommand })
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
    const result = await readActiveChannelAuthorization(readRecord)
    expectAuthFailure(result, EN.AUTH_REVOCATION_IN_PROGRESS, 3209)
  })

  it.each(
    caseRows(cases.storeFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(data)
    expect(await readActiveChannelAuthorization(readRecord)).toBe(data)
  })

  it.each(
    caseRows(cases.invalidRecord, {
      syntax: { text: '{', reason: 'invalid-json' },
      unknownChannel: {
        text: JSON.stringify({ ...ready, activeChannelId: 'unregistered' }),
        reason: 'invalid-state',
      },
    }),
  )('$name', async ({ data: { text, reason } }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(text))
    const result = await readActiveChannelAuthorization(readRecord)
    expectAuthFailure(result, EN.AUTH_STORE_RECORD_INVALID, 3207, { reason })
  })
})
