import { describe, expect, it, vi } from 'vitest'

import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readAuthStoreStateSuite } from '#test/cases/unit/auth/store/readAuthStoreState'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = readAuthStoreStateSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const configured = {
  version: 1,
  status: 'ready',
  clientConfig,
  channels: [],
  activeChannelId: null,
} satisfies AuthStoreState
const first = { channelId: 'channel-a', displayName: 'A', refreshToken: 'example-token-a' }
const second = { channelId: 'channel-b', displayName: null, refreshToken: 'example-token-b' }
const revoking = {
  version: 1,
  status: 'revoking',
  clientConfig,
  activeChannelId: null,
  pendingRefreshTokens: [second.refreshToken],
} satisfies AuthStoreState

describe('readAuthStoreState', () => {
  it(caseTitle(cases.missingRecord), async () => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(null))
    expect(await readAuthStoreState(readRecord)).toStrictEqual({ ok: true, data: null })
    expect(readRecord).toHaveBeenCalledTimes(1)
  })

  it.each(caseRows(cases.storedState, { configured, revoking }))('$name', async ({ data }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(JSON.stringify(data)))
    expect(await readAuthStoreState(readRecord)).toStrictEqual({ ok: true, data })
    expect(readRecord).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.selectionChanged), async () => {
    const before = { ...configured, channels: [first, second], activeChannelId: first.channelId }
    const after = { ...before, activeChannelId: second.channelId }
    const readRecord = vi
      .fn<ReadAuthStoreRecord>()
      .mockResolvedValueOnce(success(JSON.stringify(before)))
      .mockResolvedValueOnce(success(JSON.stringify(after)))
    expect(await readAuthStoreState(readRecord)).toStrictEqual({ ok: true, data: before })
    expect(readRecord).toHaveBeenCalledTimes(1)
    expect(await readAuthStoreState(readRecord)).toStrictEqual({ ok: true, data: after })
    expect(readRecord).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.accessFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data: accessFailure }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(accessFailure)
    expect(await readAuthStoreState(readRecord)).toBe(accessFailure)
    expect(readRecord).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.invalidRecord, {
      emptyText: { text: '', reason: 'invalid-json' },
      jsonNull: { text: 'null', reason: 'invalid-state' },
      unknownSelection: {
        text: JSON.stringify({ ...configured, activeChannelId: first.channelId }),
        reason: 'invalid-state',
      },
    }),
  )('$name', async ({ data: { text, reason } }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(text))
    expectAuthFailure(await readAuthStoreState(readRecord), EN.AUTH_STORE_RECORD_INVALID, 3207, {
      reason,
    })
    expect(readRecord).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.unexpectedRejection), async () => {
    const error = new Error('unexpected reader failure')
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockRejectedValue(error)
    await expect(readAuthStoreState(readRecord)).rejects.toBe(error)
    expect(readRecord).toHaveBeenCalledTimes(1)
  })
})
