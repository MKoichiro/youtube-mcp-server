import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { readAuthStoreState } from '#src/auth/readAuthStoreState'
import { createWslAuthStoreReader } from '#src/auth/wsl/createWslAuthStoreReader'
import { findWslAuthStoreItem } from '#src/auth/wsl/findWslAuthStoreItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWslAuthStoreReaderSuite } from '#test/cases/unit/auth/wsl/createWslAuthStoreReader'

vi.mock('#src/auth/wsl/findWslAuthStoreItem', () => ({ findWslAuthStoreItem: vi.fn() }))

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

  it.each(caseRows(cases.lookupFailure, { locked: 'locked', unavailable: 'unavailable' } as const))(
    '$name',
    async ({ data: reason }) => {
      findItem.mockResolvedValue(failure(reason))
      expect(await createWslAuthStoreReader(readItemSecret)()).toStrictEqual(failure(reason))
      expect(readItemSecret).not.toHaveBeenCalled()
    },
  )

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

  it.each(caseRows(cases.readFailure, { locked: 'locked', unavailable: 'unavailable' } as const))(
    '$name',
    async ({ data: reason }) => {
      readItemSecret.mockResolvedValue(failure(reason))
      expect(await createWslAuthStoreReader(readItemSecret)()).toStrictEqual(failure(reason))
    },
  )

  it(caseTitle(cases.rejected), async () => {
    readItemSecret.mockRejectedValue(new Error('transport details'))
    expect(await createWslAuthStoreReader(readItemSecret)()).toStrictEqual(failure('unavailable'))
  })

  it(caseTitle(cases.invalidBytes), async () => {
    readItemSecret.mockResolvedValue(success(Uint8Array.of(0xc3, 0x28)))
    expect(await createWslAuthStoreReader(readItemSecret)()).toStrictEqual(failure('unavailable'))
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
    expect(await readAuthStoreState(readRecord)).toStrictEqual(failure(reason))
  })
})
