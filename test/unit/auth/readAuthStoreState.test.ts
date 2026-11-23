import { describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import type { AuthStoreState } from '#src/auth/authStoreState'
import { type ReadAuthStoreRecord, readAuthStoreState } from '#src/auth/readAuthStoreState'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readAuthStoreStateSuite } from '#test/cases/unit/auth/readAuthStoreState'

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

  it.each(caseRows(cases.accessFailure, { locked: 'locked', unavailable: 'unavailable' } as const))(
    '$name',
    async ({ data: reason }) => {
      const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(failure(reason))
      expect(await readAuthStoreState(readRecord)).toStrictEqual({ ok: false, error: reason })
      expect(readRecord).toHaveBeenCalledTimes(1)
    },
  )

  it.each(
    caseRows(cases.invalidRecord, {
      emptyText: { text: '', error: 'invalid-json' },
      jsonNull: { text: 'null', error: 'invalid-state' },
      unknownSelection: {
        text: JSON.stringify({ ...configured, activeChannelId: first.channelId }),
        error: 'invalid-state',
      },
    }),
  )('$name', async ({ data: { text, error } }) => {
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockResolvedValue(success(text))
    expect(await readAuthStoreState(readRecord)).toStrictEqual({ ok: false, error })
    expect(readRecord).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.unexpectedRejection), async () => {
    const error = new Error('unexpected reader failure')
    const readRecord = vi.fn<ReadAuthStoreRecord>().mockRejectedValue(error)
    await expect(readAuthStoreState(readRecord)).rejects.toBe(error)
    expect(readRecord).toHaveBeenCalledTimes(1)
  })
})
