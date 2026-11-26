import { type FileHandle, open } from 'node:fs/promises'
import { devNull } from 'node:os'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acquireWslAuthStoreWriteLock } from '#src/auth/store/wsl/acquireWslAuthStoreWriteLock'
import { createWslAuthStoreReader } from '#src/auth/store/wsl/createWslAuthStoreReader'
import { createWslAuthStoreWriter } from '#src/auth/store/wsl/createWslAuthStoreWriter'
import { findWslAuthStoreItem } from '#src/auth/store/wsl/findWslAuthStoreItem'
import { readWslAuthStoreRecord } from '#src/auth/store/wsl/readWslAuthStoreRecord'
import { wslAuthStore } from '#src/auth/store/wsl/wslAuthStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { wslAuthStoreSuite } from '#test/cases/unit/auth/store/wsl/wslAuthStore'

vi.mock('#src/auth/store/wsl/acquireWslAuthStoreWriteLock', () => ({
  acquireWslAuthStoreWriteLock: vi.fn(),
}))
vi.mock('#src/auth/store/wsl/createWslAuthStoreWriter', () => ({
  createWslAuthStoreWriter: vi.fn(),
}))
vi.mock('#src/auth/store/wsl/findWslAuthStoreItem', () => ({ findWslAuthStoreItem: vi.fn() }))
vi.mock('#src/auth/store/wsl/readWslAuthStoreRecord', () => ({ readWslAuthStoreRecord: vi.fn() }))

const cases = wslAuthStoreSuite.cases
const acquire = vi.mocked(acquireWslAuthStoreWriteLock)
const findItem = vi.mocked(findWslAuthStoreItem)
const readSecret = vi.fn<Parameters<typeof createWslAuthStoreReader>[0]>()
const write = vi.fn<ReturnType<typeof createWslAuthStoreWriter>>()
const location = { collectionPath: '/collection/one', itemPath: '/item/one' }
let lock: FileHandle

beforeEach(async () => {
  vi.resetAllMocks()
  lock = await open(devNull, 'r')
  acquire.mockResolvedValue(success(lock))
  findItem.mockResolvedValue(success(location))
  readSecret.mockResolvedValue(success(new TextEncoder().encode('record')))
  vi.mocked(readWslAuthStoreRecord).mockImplementation(createWslAuthStoreReader(readSecret))
  vi.mocked(createWslAuthStoreWriter).mockReturnValue(write)
})

afterEach(async () => {
  await lock.close()
})

describe('wslAuthStore', () => {
  it(caseTitle(cases.read), async () => {
    findItem.mockResolvedValueOnce(success({ collectionPath: '/collection/empty', itemPath: null }))
    expect(await wslAuthStore.readRecord()).toStrictEqual(success(null))
    expect(await wslAuthStore.readRecord()).toStrictEqual(success('record'))
    expect(findItem).toHaveBeenCalledTimes(2)
    expect(readSecret).toHaveBeenCalledExactlyOnceWith(location.collectionPath, location.itemPath)
    expect(acquire).not.toHaveBeenCalled()
    expect(createWslAuthStoreWriter).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.update), async () => {
    let finishAcquiring!: () => void
    acquire.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishAcquiring = () => resolve(success(lock))
        }),
    )
    let writing!: () => void
    const started = new Promise<void>((resolve) => {
      writing = resolve
    })
    let finishWriting!: () => void
    const saved = success(undefined)
    const operationResult = success({ channelId: 'example-channel' })
    write.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishWriting = () => resolve(saved)
          writing()
        }),
    )

    const update = wslAuthStore.withWriteLock(async (readRecord, writeRecord) => {
      expect(await readRecord()).toStrictEqual(success('record'))
      const result = await writeRecord('changed')
      return result.ok ? operationResult : result
    })
    expect(findItem).not.toHaveBeenCalled()
    finishAcquiring()
    await started
    expect(acquire).toHaveBeenCalledOnce()
    expect(findItem).toHaveBeenCalledOnce()
    expect(readSecret).toHaveBeenCalledExactlyOnceWith(location.collectionPath, location.itemPath)
    expect(createWslAuthStoreWriter).toHaveBeenCalledExactlyOnceWith(location, lock)
    expect(write).toHaveBeenCalledExactlyOnceWith('changed')
    expect(lock.fd).toBeGreaterThanOrEqual(0)
    finishWriting()
    expect(await update).toBe(operationResult)
    expect(lock.fd).toBe(-1)
  })

  it(caseTitle(cases.acquireFailure), async () => {
    const original = failure(EN.AUTH_STORE_UNAVAILABLE)
    acquire.mockResolvedValueOnce(original)
    const operation = vi.fn()
    expect(await wslAuthStore.withWriteLock(operation)).toBe(original)
    expect(findItem).not.toHaveBeenCalled()
    expect(createWslAuthStoreWriter).not.toHaveBeenCalled()
    expect(operation).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.lookupFailure, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data: original }) => {
    findItem.mockResolvedValueOnce(original)
    const operation = vi.fn()
    expect(await wslAuthStore.withWriteLock(operation)).toBe(original)
    expect(operation).not.toHaveBeenCalled()
    expect(readSecret).not.toHaveBeenCalled()
    expect(createWslAuthStoreWriter).not.toHaveBeenCalled()
    expect(lock.fd).toBe(-1)
  })

  it(caseTitle(cases.operationFailure), async () => {
    const problem = failure(EN.AUTH_REGISTRATION_CHANGED)
    expect(await wslAuthStore.withWriteLock(() => Promise.resolve(problem))).toBe(problem)
    expect(lock.fd).toBe(-1)
  })

  it(caseTitle(cases.exception), async () => {
    const error = new Error('example failure')
    await expect(wslAuthStore.withWriteLock(() => Promise.reject(error))).rejects.toBe(error)
    expect(lock.fd).toBe(-1)
  })
})
