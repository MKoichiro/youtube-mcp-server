import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createActiveChannelClientProvider } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { readActiveChannelAuthorization } from '#src/auth/channelAccess/readActiveChannelAuthorization'
import { refreshActiveChannelAuthorization } from '#src/auth/channelAccess/refreshActiveChannelAuthorization'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createActiveChannelClientProviderSuite } from '#test/cases/unit/auth/channelAccess/createActiveChannelClientProvider'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

vi.mock('#src/auth/store/resolveAuthStore')
vi.mock('#src/auth/channelAccess/readActiveChannelAuthorization')
vi.mock('#src/auth/channelAccess/refreshActiveChannelAuthorization')

const cases = createActiveChannelClientProviderSuite.cases
const read = vi.mocked(readActiveChannelAuthorization)
const refresh = vi.mocked(refreshActiveChannelAuthorization)
const first = {
  channelId: 'channel-a',
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  refreshToken: 'grant-a',
}
const second = { ...first, channelId: 'channel-b', refreshToken: 'grant-b' }
const firstToken = {
  authorization: first,
  accessToken: 'access-a',
  access: 'readOnly',
  expiresAt: 2000,
} as const
const secondToken = {
  authorization: second,
  accessToken: 'access-b',
  access: 'readOnly',
  expiresAt: 2000,
} as const
const signal = new AbortController().signal

/**
 * Creates a gate for controlling the order of concurrent client requests.
 *
 * @returns A pending promise and the function that releases it.
 */
const gate = () => {
  let open!: () => void
  const promise = new Promise<void>((resolve) => {
    open = resolve
  })
  return { open, promise }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(1000)
  vi.mocked(resolveAuthStore).mockReturnValue(
    success({
      readRecord: vi.fn(() => Promise.resolve(success(null))),
      withWriteLock: vi.fn(() => Promise.resolve(failure(EN.AUTH_STORE_UNAVAILABLE))),
    }),
  )
  read.mockResolvedValue(success(first))
  refresh.mockResolvedValue(success(firstToken))
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createActiveChannelClientProvider', () => {
  it(caseTitle(cases.storeUnavailable), async () => {
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    vi.mocked(resolveAuthStore).mockReturnValue(problem)
    const get = createActiveChannelClientProvider()

    expect(await get('read', signal)).toBe(problem)
    expect(read).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.discardAfterReadFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      missing: failure(EN.AUTH_CONNECTION_REQUIRED, { params: { loginCommand: 'auth login' } }),
      revoking: failure(EN.AUTH_REVOCATION_IN_PROGRESS),
    }),
  )('$name', async ({ data: problem }) => {
    const get = createActiveChannelClientProvider()
    expect((await get('read', signal)).ok).toBe(true)
    read.mockResolvedValueOnce(problem)
    expect(await get('read', signal)).toBe(problem)
    expect(refresh).toHaveBeenCalledTimes(1)

    expect((await get('read', signal)).ok).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.refreshFailure), async () => {
    const get = createActiveChannelClientProvider()
    expect((await get('read', signal)).ok).toBe(true)
    read.mockResolvedValueOnce(success(second))
    const problem = failure(EN.AUTH_STORED_TOKEN_REJECTED)
    refresh.mockResolvedValueOnce(problem)
    expect(await get('read', signal)).toBe(problem)

    expect((await get('read', signal)).ok).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it(caseTitle(cases.reuseWriteAccess), async () => {
    const get = createActiveChannelClientProvider()
    refresh.mockResolvedValueOnce(success({ ...firstToken, access: 'readWrite' }))

    expect((await get('read', signal)).ok).toBe(true)
    expect(await get('write', signal)).toMatchObject({
      ok: true,
      data: { channelId: first.channelId },
    })
    expect(read).toHaveBeenCalledTimes(2)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.commentWriteConnectionRequired), async () => {
    const problem = failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: 'auth login --client-file <path>' },
    })
    read.mockResolvedValueOnce(problem)
    const get = createActiveChannelClientProvider()

    expect(await get('write', signal, first.channelId)).toBe(problem)
    expect(refresh).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.commentWriteReadOnly), async () => {
    const get = createActiveChannelClientProvider()

    expectAuthFailure(
      await get('write', signal, first.channelId),
      EN.AUTH_WRITE_SCOPE_NOT_GRANTED,
      3233,
    )
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.commentWriteCachedMismatch), async () => {
    refresh.mockResolvedValueOnce(success({ ...firstToken, access: 'readWrite' }))
    const get = createActiveChannelClientProvider()
    expect((await get('write', signal, first.channelId)).ok).toBe(true)

    expectAuthFailure(
      await get('write', signal, second.channelId),
      EN.AUTH_EXPECTED_CHANNEL_MISMATCH,
      3237,
    )
    expect(read).toHaveBeenCalledTimes(2)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.readOnlyOnFirstWrite), async () => {
    const get = createActiveChannelClientProvider()

    expectAuthFailure(await get('write', signal), EN.AUTH_WRITE_SCOPE_NOT_GRANTED, 3233)
    expect(refresh).toHaveBeenCalledTimes(1)

    expect((await get('read', signal)).ok).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.writeRefreshFailure, {
      unsupportedScope: failure(EN.AUTH_SCOPE_NOT_GRANTED),
      refreshFailed: failure(EN.AUTH_TOKEN_REFRESH_FAILED),
    }),
  )('$name', async ({ data: problem }) => {
    const get = createActiveChannelClientProvider()
    expect((await get('read', signal)).ok).toBe(true)
    refresh.mockResolvedValueOnce(problem)

    expect(await get('write', signal)).toBe(problem)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.commentConnectionRequired), async () => {
    const problem = failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: 'auth login --client-file <path>' },
    })
    read.mockResolvedValueOnce(problem)
    const get = createActiveChannelClientProvider()

    expect(await get('readComments', signal)).toBe(problem)
    expect(refresh).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.readOnlyOnFirstCommentRead), async () => {
    const get = createActiveChannelClientProvider()

    expectAuthFailure(
      await get('readComments', signal),
      EN.AUTH_COMMENT_READ_SCOPE_NOT_GRANTED,
      3236,
    )
    expect(refresh).toHaveBeenCalledTimes(1)

    expect((await get('read', signal)).ok).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.reuseCommentAccess), async () => {
    refresh.mockResolvedValueOnce(success({ ...firstToken, access: 'readWrite' }))
    const get = createActiveChannelClientProvider()

    expect(await get('readComments', signal)).toMatchObject({
      ok: true,
      data: { channelId: first.channelId },
    })
    expect((await get('readComments', signal)).ok).toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.commentRefreshFailure, {
      unsupportedScope: failure(EN.AUTH_SCOPE_NOT_GRANTED),
      refreshFailed: failure(EN.AUTH_TOKEN_REFRESH_FAILED),
    }),
  )('$name', async ({ data: problem }) => {
    refresh.mockResolvedValueOnce(problem)
    const get = createActiveChannelClientProvider()

    expect(await get('readComments', signal)).toBe(problem)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.expiredAtRelease), async () => {
    const get = createActiveChannelClientProvider()
    refresh.mockImplementationOnce(() => {
      vi.mocked(Date.now).mockReturnValue(2000)
      return Promise.resolve(success(firstToken))
    })
    expectAuthFailure(await get('read', signal), EN.AUTH_TOKEN_RESPONSE_INVALID, 3226)

    refresh.mockResolvedValueOnce(success({ ...firstToken, expiresAt: 3000 }))
    expect((await get('read', signal)).ok).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it.each(caseRows(cases.lateRefresh, { switch: 'switch', locked: 'locked' } as const))(
    '$name',
    async ({ data }) => {
      const started = gate()
      const release = gate()
      refresh.mockImplementationOnce(async () => {
        started.open()
        await release.promise
        return success(firstToken)
      })
      const get = createActiveChannelClientProvider()
      const earlier = get('read', signal)
      await started.promise
      if (data === 'switch') {
        read.mockResolvedValue(success(second))
        refresh.mockResolvedValue(success(secondToken))
        expect(await get('read', signal)).toMatchObject({
          ok: true,
          data: { channelId: second.channelId },
        })
      } else {
        const problem = failure(EN.AUTH_STORE_LOCKED)
        read.mockResolvedValueOnce(problem)
        expect(await get('read', signal)).toBe(problem)
      }
      const beforeRelease = refresh.mock.calls.length
      release.open()
      expect(await earlier).toMatchObject({ ok: true, data: { channelId: first.channelId } })

      const currentId = data === 'switch' ? second.channelId : first.channelId
      expect(await get('read', signal)).toMatchObject({ ok: true, data: { channelId: currentId } })
      expect(refresh).toHaveBeenCalledTimes(beforeRelease + (data === 'locked' ? 1 : 0))
    },
  )

  it(caseTitle(cases.cancelBeforeRead), async () => {
    const get = createActiveChannelClientProvider()
    const reason = new Error('request cancelled')
    await expect(get('read', AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(read).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuringRead, {
      found: success(first),
      locked: failure(EN.AUTH_STORE_LOCKED),
    }),
  )('$name', async ({ data }) => {
    const get = createActiveChannelClientProvider()
    const controller = new AbortController()
    const reason = new Error('request cancelled')
    read.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })
    await expect(get('read', controller.signal)).rejects.toBe(reason)
    expect(refresh).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuringRefresh, {
      updated: success(firstToken),
      rejected: failure(EN.AUTH_STORED_TOKEN_REJECTED),
    }),
  )('$name', async ({ data }) => {
    const get = createActiveChannelClientProvider()
    const controller = new AbortController()
    const reason = new Error('request cancelled')
    refresh.mockImplementationOnce((_lock, _expected, requestSignal) => {
      expect(requestSignal).toBe(controller.signal)
      controller.abort(reason)
      return Promise.resolve(data)
    })
    await expect(get('read', controller.signal)).rejects.toBe(reason)
    expect((await get('read', signal)).ok).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
