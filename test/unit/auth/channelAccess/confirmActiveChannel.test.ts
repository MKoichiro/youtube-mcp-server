import { describe, expect, it, vi } from 'vitest'

import { confirmActiveChannel } from '#src/auth/channelAccess/confirmActiveChannel'
import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { confirmActiveChannelSuite } from '#test/cases/unit/auth/channelAccess/confirmActiveChannel'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = confirmActiveChannelSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const first = { channelId: 'channel-a', displayName: null, refreshToken: 'example-token-a' }
const second = { channelId: 'channel-b', displayName: null, refreshToken: 'example-token-b' }
const ready = {
  version: 1,
  status: 'ready',
  clientConfig,
  channels: [first, second],
  activeChannelId: first.channelId,
} satisfies AuthStoreState
const signal = new AbortController().signal

describe('confirmActiveChannel', () => {
  it(caseTitle(cases.switchChannel), async () => {
    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValueOnce(success(JSON.stringify(ready)))
      .mockResolvedValueOnce(
        success(JSON.stringify({ ...ready, activeChannelId: second.channelId })),
      )

    expect(await confirmActiveChannel(readRecord, first.channelId, signal)).toStrictEqual(
      success(undefined),
    )
    const result = await confirmActiveChannel(readRecord, first.channelId, signal)
    expectAuthFailure(result, EN.AUTH_REGISTRATION_CHANGED, 3210)
    expect(readRecord).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.revoking), async () => {
    const state = {
      version: 1,
      status: 'revoking',
      clientConfig,
      activeChannelId: null,
      pendingRefreshTokens: [first.refreshToken],
    } satisfies AuthStoreState
    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValue(success(JSON.stringify(state)))

    const result = await confirmActiveChannel(readRecord, first.channelId, signal)
    expectAuthFailure(result, EN.AUTH_REVOCATION_IN_PROGRESS, 3209)
  })

  it.each(
    caseRows(cases.noRegistration, {
      empty: {
        record: JSON.stringify({ ...ready, activeChannelId: null, channels: [] }),
        loginCommand: 'auth login',
      },
      missing: { record: null, loginCommand: 'auth login --client-file <path>' },
    }),
  )('$name', async ({ data: { record, loginCommand } }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(record))
    const result = await confirmActiveChannel(readRecord, first.channelId, signal)
    expectAuthFailure(result, EN.AUTH_CONNECTION_REQUIRED, 3201, { loginCommand })
  })

  it(caseTitle(cases.storeFailure), async () => {
    const locked = failure(EN.AUTH_STORE_LOCKED)
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(locked)
    expect(await confirmActiveChannel(readRecord, first.channelId, signal)).toBe(locked)
  })

  it(caseTitle(cases.cancelBeforeRead), async () => {
    const reason = new Error('request cancelled')
    const readRecord = vi.fn<ReadAuthStoreRecord>()
    await expect(
      confirmActiveChannel(readRecord, first.channelId, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(readRecord).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuringRead, {
      selected: success(JSON.stringify(ready)),
      locked: failure(EN.AUTH_STORE_LOCKED),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('request cancelled during read')
    const readRecord = vi.fn<ReadAuthStoreRecord>(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })

    await expect(confirmActiveChannel(readRecord, first.channelId, controller.signal)).rejects.toBe(
      reason,
    )
    expect(readRecord).toHaveBeenCalledTimes(1)
  })
})
