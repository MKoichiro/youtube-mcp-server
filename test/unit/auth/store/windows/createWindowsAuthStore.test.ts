import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acquireWindowsAuthStoreWriteLock } from '#src/auth/store/windows/acquireWindowsAuthStoreWriteLock'
import { createWindowsAuthStore } from '#src/auth/store/windows/createWindowsAuthStore'
import { createWindowsAuthStoreReader } from '#src/auth/store/windows/createWindowsAuthStoreReader'
import { createWindowsAuthStoreWriter } from '#src/auth/store/windows/createWindowsAuthStoreWriter'
import { unprotectWindowsAuthRecord } from '#src/auth/store/windows/windowsAuthStoreProtection'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWindowsAuthStoreSuite } from '#test/cases/unit/auth/store/windows/createWindowsAuthStore'

vi.mock('#src/auth/store/windows/acquireWindowsAuthStoreWriteLock', () => ({
  acquireWindowsAuthStoreWriteLock: vi.fn(),
}))
vi.mock('#src/auth/store/windows/createWindowsAuthStoreReader', () => ({
  createWindowsAuthStoreReader: vi.fn(),
}))
vi.mock('#src/auth/store/windows/createWindowsAuthStoreWriter', () => ({
  createWindowsAuthStoreWriter: vi.fn(),
}))
vi.mock('#src/auth/store/windows/windowsAuthStoreProtection', () => ({
  unprotectWindowsAuthRecord: vi.fn(),
}))

const cases = createWindowsAuthStoreSuite.cases
const defaultRoot = 'C:\\Users\\Example\\AppData\\Local'
const explicitRoot = 'D:\\Example'
const read = vi.fn<ReturnType<typeof createWindowsAuthStoreReader>>()
const write = vi.fn<ReturnType<typeof createWindowsAuthStoreWriter>>()
const release = vi.fn<() => Promise<void>>()
const acquire = vi.mocked(acquireWindowsAuthStoreWriteLock)

/**
 * Creates a pending operation that the test can complete explicitly.
 *
 * @returns A promise and its completion function.
 */
const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('LOCALAPPDATA', defaultRoot)
  vi.mocked(createWindowsAuthStoreReader).mockReturnValue(read)
  vi.mocked(createWindowsAuthStoreWriter).mockReturnValue(write)
  release.mockResolvedValue(undefined)
  acquire.mockResolvedValue(success({ [Symbol.asyncDispose]: release }))
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('createWindowsAuthStore', () => {
  it.each(
    caseRows(cases.root, {
      explicit: { argument: explicitRoot, expected: explicitRoot },
      environment: { argument: undefined, expected: defaultRoot },
    }),
  )('$name', async ({ data }) => {
    const store = createWindowsAuthStore(data.argument)
    vi.stubEnv('LOCALAPPDATA', 'C:\\Changed')
    expect(createWindowsAuthStoreReader).toHaveBeenCalledExactlyOnceWith(
      unprotectWindowsAuthRecord,
      data.expected,
    )
    expect(createWindowsAuthStoreWriter).toHaveBeenCalledExactlyOnceWith(data.expected)
    const record = success('example record')
    read.mockResolvedValueOnce(record)
    expect(await store.readRecord()).toBe(record)
    expect(acquire).not.toHaveBeenCalled()
    const operationResult = success({ channelId: 'example-channel' })
    const operation = vi.fn(() => Promise.resolve(operationResult))
    expect(await store.withWriteLock(operation)).toBe(operationResult)
    expect(acquire).toHaveBeenCalledExactlyOnceWith(data.expected)
    expect(operation).toHaveBeenCalledExactlyOnceWith(read, write)
    expect(acquire).toHaveBeenCalledBefore(operation)
    expect(release).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.acquireFailure), async () => {
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    acquire.mockResolvedValueOnce(problem)
    const operation = vi.fn()
    const store = createWindowsAuthStore()
    expect(await store.withWriteLock(operation)).toBe(problem)
    expect(operation).not.toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
    expect(release).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.completion), async () => {
    const store = createWindowsAuthStore()
    const writing = deferred()
    const allowSave = deferred()
    const releasing = deferred()
    const allowRelease = deferred()
    const saved = success(undefined)
    write.mockImplementationOnce(async () => {
      writing.resolve()
      await allowSave.promise
      return saved
    })
    release.mockImplementationOnce(() => {
      releasing.resolve()
      return allowRelease.promise
    })

    let completed = false
    const update = store
      .withWriteLock((_readRecord, writeRecord) => writeRecord('record'))
      .then((result) => {
        completed = true
        return result
      })
    await writing.promise
    expect(release).not.toHaveBeenCalled()
    expect(completed).toBe(false)
    allowSave.resolve()
    await releasing.promise
    expect(completed).toBe(false)
    allowRelease.resolve()
    expect(await update).toBe(saved)
    expect(release).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.operationFailure), async () => {
    const problem = failure(EN.AUTH_REGISTRATION_CHANGED)
    const store = createWindowsAuthStore()
    expect(await store.withWriteLock(() => Promise.resolve(problem))).toBe(problem)
    expect(release).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.exception, {
      synchronous: (cause: Error): Promise<never> => {
        throw cause
      },
      rejected: (cause: Error) => Promise.reject(cause),
    }),
  )('$name', async ({ data: fail }) => {
    const cause = new Error('example failure')
    const store = createWindowsAuthStore()
    await expect(store.withWriteLock(() => fail(cause))).rejects.toBe(cause)
    expect(release).toHaveBeenCalledOnce()
  })
})
