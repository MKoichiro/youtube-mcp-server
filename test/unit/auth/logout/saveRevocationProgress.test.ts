import { describe, expect, it, vi } from 'vitest'

import { saveRevocationProgress } from '#src/auth/logout/saveRevocationProgress'
import type { WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { saveRevocationProgressSuite } from '#test/cases/unit/auth/logout/saveRevocationProgress'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = saveRevocationProgressSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
/**
 * Creates a revocation record for the test client.
 *
 * @param pendingRefreshTokens - Tokens still awaiting revocation, in order.
 * @returns The revoking state containing the pending tokens.
 */
const revoking = (
  pendingRefreshTokens: string[],
): Extract<AuthStoreState, { status: 'revoking' }> => ({
  version: 1,
  status: 'revoking',
  activeChannelId: null,
  clientConfig,
  pendingRefreshTokens,
})
/**
 * Creates a successful record writer for revocation progress.
 *
 * @returns A writer spy that resolves with a void success result.
 */
const createWriter = () => vi.fn<WriteAuthStoreRecord>().mockResolvedValue(success(undefined))

describe('saveRevocationProgress', () => {
  it.each(
    caseRows(cases.remaining, {
      middle: { pending: ['token-c', 'token-a', 'token-b'], remaining: ['token-c', 'token-b'] },
      duplicate: {
        pending: ['token-a', 'token-b', 'token-a', 'token-c', 'token-b'],
        remaining: ['token-b', 'token-c', 'token-b'],
      },
    }),
  )('$name', async ({ data: { pending, remaining } }) => {
    const state = revoking(pending)
    const before = structuredClone(state)
    const write = createWriter()
    expect(await saveRevocationProgress(write, state, 'token-a')).toStrictEqual(success(undefined))
    expect(write).toHaveBeenCalledTimes(1)
    const [text] = write.mock.calls[0]!
    expect(JSON.parse(text)).toStrictEqual({ ...before, pendingRefreshTokens: remaining })
    expect(state).toStrictEqual(before)
  })

  it.each(caseRows(cases.complete, { last: ['token-a'], duplicate: ['token-a', 'token-a'] }))(
    '$name',
    async ({ data }) => {
      const write = createWriter()
      expect(await saveRevocationProgress(write, revoking(data), 'token-a')).toStrictEqual(
        success(undefined),
      )
      expect(write).toHaveBeenCalledTimes(1)
      const [text] = write.mock.calls[0]!
      expect(JSON.parse(text)).toStrictEqual({
        version: 1,
        status: 'ready',
        clientConfig,
        activeChannelId: null,
        channels: [],
      })
    },
  )

  it(caseTitle(cases.unknownToken), async () => {
    const write = createWriter()
    await expect(
      saveRevocationProgress(write, revoking(['token-a']), 'token-x'),
    ).rejects.toStrictEqual(
      new RangeError('Expected the confirmed token to be pending revocation.'),
    )
    expect(write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidState), async () => {
    const write = createWriter()
    const state = {
      ...revoking(['token-a', 'token-b']),
      clientConfig: { ...clientConfig, clientId: '' },
    }
    expectAuthFailure(
      await saveRevocationProgress(write, state, 'token-a'),
      EN.AUTH_STORE_RECORD_INVALID,
      3207,
      {
        reason: 'invalid-state',
      },
    )
    expect(write).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.retry), async () => {
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    const write = createWriter().mockResolvedValueOnce(problem)
    const state = revoking(['token-a', 'token-b'])
    const before = structuredClone(state)
    expect(await saveRevocationProgress(write, state, 'token-a')).toBe(problem)
    expect(state).toStrictEqual(before)
    expect(await saveRevocationProgress(write, state, 'token-a')).toStrictEqual(success(undefined))
    expect(write).toHaveBeenCalledTimes(2)
    const [firstWrite] = write.mock.calls[0]!
    const [retryWrite] = write.mock.calls[1]!
    expect(JSON.parse(firstWrite)).toStrictEqual(revoking(['token-b']))
    expect(retryWrite).toBe(firstWrite)
  })
})
