import { win32 } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createWindowsAuthStoreWriter } from '#src/auth/store/windows/createWindowsAuthStoreWriter'
import { protectWindowsAuthRecord } from '#src/auth/store/windows/windowsAuthStoreProtection'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWindowsAuthStoreWriterSuite } from '#test/cases/unit/auth/store/windows/createWindowsAuthStoreWriter'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const fs = vi.hoisted(() => ({
  stat: vi.fn<(path: string) => Promise<{ isDirectory: () => boolean }>>(),
  mkdir: vi.fn(),
  open: vi.fn<(path: string, flags: string) => Promise<typeof handle>>(),
  rename: vi.fn(),
  unlink: vi.fn(),
}))
vi.mock('node:fs/promises', () => fs)
vi.mock('#src/auth/store/windows/windowsAuthStoreProtection', () => ({
  protectWindowsAuthRecord: vi.fn(),
}))

const handle = {
  writeFile: vi.fn(),
  sync: vi.fn(),
  [Symbol.asyncDispose]: vi.fn(),
}
const protect = vi.mocked(protectWindowsAuthRecord)
const cases = createWindowsAuthStoreWriterSuite.cases
const originalPlatform = process.platform
const root = 'C:\\Users\\Test User\\AppData\\Local'
const directory = win32.join(root, 'youtube-mcp-server', 'auth')
const recordPath = win32.join(directory, 'state.dpapi')
const plaintext = '{"example":"first"}'
const ciphertext = Buffer.from([255, 192, 0, 128])
const fileError = new Error('example file error')

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  vi.stubEnv('LOCALAPPDATA', root)
  vi.resetAllMocks()
  protect.mockResolvedValue(success(ciphertext))
  fs.stat.mockResolvedValue({ isDirectory: () => true })
  fs.open.mockResolvedValue(handle)
  fs.unlink.mockResolvedValue(undefined)
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
  vi.unstubAllEnvs()
})

describe('createWindowsAuthStoreWriter', () => {
  it(caseTitle(cases.save), async () => {
    const writer = createWindowsAuthStoreWriter()
    expect(await writer(plaintext)).toStrictEqual(success(undefined))
    expect(protect).toHaveBeenCalledExactlyOnceWith(plaintext)
    expect(fs.stat).toHaveBeenCalledExactlyOnceWith(root)
    expect(fs.mkdir).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true })
    expect(protect).toHaveBeenCalledBefore(fs.stat)
    expect(fs.stat).toHaveBeenCalledBefore(fs.mkdir)
    expect(fs.mkdir).toHaveBeenCalledBefore(fs.open)
    expect(fs.open).toHaveBeenCalledBefore(handle.writeFile)
    expect(handle.writeFile).toHaveBeenCalledExactlyOnceWith(ciphertext)
    expect(handle.writeFile).toHaveBeenCalledBefore(handle.sync)
    expect(handle.sync).toHaveBeenCalledBefore(handle[Symbol.asyncDispose])
    expect(handle[Symbol.asyncDispose]).toHaveBeenCalledBefore(fs.rename)

    const nextText = '{"example":"second"}'
    const nextBytes = Buffer.from([0, 254])
    protect.mockResolvedValueOnce(success(nextBytes))
    expect(await writer(nextText)).toStrictEqual(success(undefined))
    expect(protect).toHaveBeenLastCalledWith(nextText)
    expect(handle.writeFile.mock.calls).toStrictEqual([[ciphertext], [nextBytes]])

    const tempPaths = fs.open.mock.calls.map(([path, flags]) => {
      expect(flags).toBe('wx')
      expect(win32.dirname(path)).toBe(directory)
      expect(win32.basename(path)).toMatch(/^state\.dpapi\.[\w-]+\.tmp$/)
      return path
    })
    expect(tempPaths).toHaveLength(2)
    expect(new Set(tempPaths).size).toBe(2)
    expect(fs.rename.mock.calls).toStrictEqual(tempPaths.map((path) => [path, recordPath]))
    expect(fs.unlink).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.unsupported, {
      platform: { platform: 'linux', root },
      path: { platform: 'win32', root: 'relative' },
    }),
  )('$name', async ({ data }) => {
    Object.defineProperty(process, 'platform', { value: data.platform })
    expectAuthFailure(
      await createWindowsAuthStoreWriter(data.root)(plaintext),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(protect).not.toHaveBeenCalled()
    expect(fs.stat).not.toHaveBeenCalled()
    expect(fs.mkdir).not.toHaveBeenCalled()
    expect(fs.open).not.toHaveBeenCalled()
    expect(fs.rename).not.toHaveBeenCalled()
    expect(fs.unlink).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.protection, {
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
      empty: success(Buffer.alloc(0)),
    }),
  )('$name', async ({ data }) => {
    protect.mockResolvedValueOnce(data)
    const result = await createWindowsAuthStoreWriter()(plaintext)
    if (data.ok) {
      expectAuthFailure(result, EN.AUTH_STORE_UNAVAILABLE, 3204)
    } else {
      expect(result).toBe(data)
    }
    expect(protect).toHaveBeenCalledExactlyOnceWith(plaintext)
    expect(fs.stat).not.toHaveBeenCalled()
    expect(fs.mkdir).not.toHaveBeenCalled()
    expect(fs.open).not.toHaveBeenCalled()
    expect(fs.rename).not.toHaveBeenCalled()
    expect(fs.unlink).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.beforeOwnership, {
      stat: () => fs.stat.mockRejectedValueOnce(fileError),
      regularFile: () => fs.stat.mockResolvedValueOnce({ isDirectory: () => false }),
      mkdir: () => fs.mkdir.mockRejectedValueOnce(fileError),
      collision: () =>
        fs.open.mockRejectedValueOnce(Object.assign(new Error('collision'), { code: 'EEXIST' })),
    }),
  )('$name', async ({ data: fail }) => {
    fail()
    expectAuthFailure(
      await createWindowsAuthStoreWriter()(plaintext),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(handle.writeFile).not.toHaveBeenCalled()
    expect(fs.rename).not.toHaveBeenCalled()
    expect(fs.unlink).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.afterOwnership, {
      write: 'write',
      sync: 'sync',
      close: 'close',
      rename: 'rename',
      cleanup: 'cleanup',
    } as const),
  )('$name', async ({ data: phase }) => {
    const operation = {
      write: handle.writeFile,
      sync: handle.sync,
      close: handle[Symbol.asyncDispose],
      rename: fs.rename,
      cleanup: fs.rename,
    }[phase]
    operation.mockRejectedValueOnce(fileError)
    if (phase === 'cleanup') {
      fs.unlink.mockRejectedValueOnce(fileError)
    }

    expectAuthFailure(
      await createWindowsAuthStoreWriter()(plaintext),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    const tempPath = fs.open.mock.calls[0]?.[0]
    expect(tempPath).toEqual(expect.any(String))
    expect(fs.open).toHaveBeenCalledExactlyOnceWith(tempPath, 'wx')
    expect(tempPath).not.toBe(recordPath)
    expect(handle[Symbol.asyncDispose]).toHaveBeenCalledOnce()
    expect(handle[Symbol.asyncDispose]).toHaveBeenCalledBefore(fs.unlink)
    expect(fs.unlink).toHaveBeenCalledExactlyOnceWith(tempPath)
    if (phase === 'rename' || phase === 'cleanup') {
      expect(fs.rename).toHaveBeenCalledExactlyOnceWith(tempPath, recordPath)
      expect(fs.rename).toHaveBeenCalledBefore(fs.unlink)
    } else {
      expect(fs.rename).not.toHaveBeenCalled()
    }
  })
})
