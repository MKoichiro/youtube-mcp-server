import { beforeEach, describe, expect, it, vi } from 'vitest'

import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { createWslAuthStoreReader } from '#src/auth/store/wsl/createWslAuthStoreReader'
import { findWslAuthStoreItem } from '#src/auth/store/wsl/findWslAuthStoreItem'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWslAuthStoreReaderSuite } from '#test/cases/unit/auth/store/wsl/createWslAuthStoreReader'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

vi.mock('#src/auth/store/wsl/findWslAuthStoreItem', () => ({ findWslAuthStoreItem: vi.fn() }))

const cases = createWslAuthStoreReaderSuite.cases
const findItem = vi.mocked(findWslAuthStoreItem)
const readItemSecret = vi.fn<Parameters<typeof createWslAuthStoreReader>[0]>()
const location = {
  collectionPath: '/org/freedesktop/secrets/collection/first',
  itemPath: '/org/freedesktop/secrets/item/1',
}
const encoder = new TextEncoder()

beforeEach(() => {
  vi.resetAllMocks()
  findItem.mockResolvedValue(success(location))
})

describe('createWslAuthStoreReader', () => {
  it(caseTitle(cases.absent), async () => {
    findItem.mockResolvedValue(success({ ...location, itemPath: null }))
    expect(await createWslAuthStoreReader(readItemSecret)()).toStrictEqual(success(null))
    expect(readItemSecret).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.lookupFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data: original }) => {
    findItem.mockResolvedValue(original)
    expect(await createWslAuthStoreReader(readItemSecret)()).toBe(original)
    expect(readItemSecret).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.fresh), async () => {
    const second = {
      collectionPath: '/org/freedesktop/secrets/collection/second',
      itemPath: '/org/freedesktop/secrets/item/2',
    }
    findItem.mockResolvedValueOnce(success(location)).mockResolvedValueOnce(success(second))
    readItemSecret
      .mockResolvedValueOnce(success(encoder.encode('動画🎬')))
      .mockResolvedValueOnce(success(encoder.encode('更新')))
    const readRecord = createWslAuthStoreReader(readItemSecret)
    expect(findItem).not.toHaveBeenCalled()
    expect(await readRecord()).toStrictEqual(success('動画🎬'))
    expect(await readRecord()).toStrictEqual(success('更新'))
    expect(findItem).toHaveBeenCalledTimes(2)
    expect(readItemSecret.mock.calls).toStrictEqual([
      [location.collectionPath, location.itemPath],
      [second.collectionPath, second.itemPath],
    ])
  })

  it.each(
    caseRows(cases.readFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data: original }) => {
    readItemSecret.mockResolvedValue(original)
    expect(await createWslAuthStoreReader(readItemSecret)()).toBe(original)
  })

  it(caseTitle(cases.rejected), async () => {
    readItemSecret.mockRejectedValue(new Error('transport details'))
    const error = expectAuthFailure(
      await createWslAuthStoreReader(readItemSecret)(),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(error.message).not.toContain('transport details')
  })

  it(caseTitle(cases.invalidBytes), async () => {
    readItemSecret.mockResolvedValue(success(Uint8Array.of(0xc3, 0x28)))
    expectAuthFailure(
      await createWslAuthStoreReader(readItemSecret)(),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
  })

  it.each(
    caseRows(cases.invalidRecord, {
      empty: { text: '', reason: 'invalid-json' },
      syntax: { text: '{', reason: 'invalid-json' },
      schema: { text: '{}', reason: 'invalid-state' },
    }),
  )('$name', async ({ data: { text, reason } }) => {
    readItemSecret.mockResolvedValue(success(encoder.encode(text)))
    const readRecord = createWslAuthStoreReader(readItemSecret)
    expect(await readRecord()).toStrictEqual(success(text))
    expectAuthFailure(await readAuthStoreState(readRecord), EN.AUTH_STORE_RECORD_INVALID, 3207, {
      reason,
    })
  })
})
