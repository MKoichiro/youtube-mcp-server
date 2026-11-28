import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import {
  createWindowsAuthStoreReader,
  resolveWindowsAuthStorePath,
} from '#src/auth/store/windows/createWindowsAuthStoreReader'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWindowsAuthStoreReaderSuite } from '#test/cases/unit/auth/store/windows/createWindowsAuthStoreReader'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = createWindowsAuthStoreReaderSuite.cases
const root = 'C:\\Users\\Test User\\AppData\\Local'
const path = root + '\\youtube-mcp-server\\auth\\state.dpapi'
const originalPlatform = process.platform

const fs = vi.hoisted(() => ({
  readFile: vi.fn<(path: string) => Promise<Buffer>>(),
  stat: vi.fn<(path: string) => Promise<{ isDirectory: () => boolean }>>(),
}))
vi.mock('node:fs/promises', () => fs)

const unprotect = vi.fn<(ciphertext: Buffer) => Promise<Result<string>>>()
/**
 * Creates a filesystem error for the reader test.
 *
 * @param code - Node.js error code to attach.
 * @returns An Error with the specified code.
 */
const fileError = (code: string) => Object.assign(new Error('file access failed'), { code })

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  vi.stubEnv('LOCALAPPDATA', root)
  vi.resetAllMocks()
})

afterEach(() => {
  vi.unstubAllEnvs()
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('createWindowsAuthStoreReader', () => {
  it.each(
    caseRows(cases.paths, {
      absoluteDrive: { input: root, expected: path },
      networkShare: {
        input: '\\\\server\\share\\Local',
        expected: '\\\\server\\share\\Local\\youtube-mcp-server\\auth\\state.dpapi',
      },
      empty: { input: '', expected: undefined },
      relative: { input: 'relative', expected: undefined },
      driveRelative: { input: 'C:relative', expected: undefined },
      rootRelative: { input: '\\relative', expected: undefined },
    }),
  )('$name', ({ data: { input, expected } }) => {
    expect(resolveWindowsAuthStorePath(input)).toBe(expected)
  })

  it.each(
    caseRows(cases.unsupported, {
      nonWindows: { platform: 'linux', directory: root },
      missingPath: { platform: 'win32', directory: '' },
    }),
  )('$name', async ({ data: { platform, directory } }) => {
    Object.defineProperty(process, 'platform', { value: platform })
    vi.stubEnv('LOCALAPPDATA', directory)
    expectAuthFailure(
      await createWindowsAuthStoreReader(unprotect)(),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(fs.readFile).not.toHaveBeenCalled()
    expect(fs.stat).not.toHaveBeenCalled()
    expect(unprotect).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.missingRecord, {
      directory: { directory: true, error: null },
      regularFile: { directory: false, error: null },
      missingRoot: { directory: false, error: 'ENOENT' },
      inaccessibleRoot: { directory: false, error: 'EACCES' },
    }),
  )('$name', async ({ data: { directory, error } }) => {
    fs.readFile.mockRejectedValue(fileError('ENOENT'))
    if (error === null) {
      fs.stat.mockResolvedValue({ isDirectory: () => directory })
    } else {
      fs.stat.mockRejectedValue(fileError(error))
    }
    const result = await createWindowsAuthStoreReader(unprotect)()
    if (directory) {
      expect(result).toStrictEqual(success(null))
    } else {
      expectAuthFailure(result, EN.AUTH_STORE_UNAVAILABLE, 3204)
    }
    expect(fs.readFile).toHaveBeenCalledExactlyOnceWith(path)
    expect(fs.stat).toHaveBeenCalledExactlyOnceWith(root)
    expect(unprotect).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.unreadable, {
      denied: 'denied',
      empty: 'empty',
    }),
  )('$name', async ({ data }) => {
    if (data === 'denied') {
      fs.readFile.mockRejectedValue(fileError('EACCES'))
    } else {
      fs.readFile.mockResolvedValue(Buffer.alloc(0))
    }
    expectAuthFailure(
      await createWindowsAuthStoreReader(unprotect)(),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(fs.stat).not.toHaveBeenCalled()
    expect(unprotect).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.freshState), async () => {
    const ready = {
      version: 1,
      clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
      status: 'ready',
      channels: [],
      activeChannelId: null,
    }
    const revoking = {
      version: 1,
      clientConfig: ready.clientConfig,
      status: 'revoking',
      pendingRefreshTokens: ['example-token'],
      activeChannelId: null,
    }
    const first = Buffer.from([0, 255])
    const second = Buffer.from([195, 40])
    fs.readFile.mockResolvedValueOnce(first).mockResolvedValueOnce(second)
    unprotect
      .mockResolvedValueOnce(success(JSON.stringify(ready)))
      .mockResolvedValueOnce(success(JSON.stringify(revoking)))

    const reader = createWindowsAuthStoreReader(unprotect)
    expect(await readAuthStoreState(reader)).toStrictEqual(success(ready))
    expect(await readAuthStoreState(reader)).toStrictEqual(success(revoking))
    expect(fs.readFile.mock.calls).toStrictEqual([[path], [path]])
    expect(unprotect.mock.calls).toStrictEqual([[first], [second]])
    expect(fs.stat).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.decryptionFailure), async () => {
    const ciphertext = Buffer.from([255])
    fs.readFile.mockResolvedValue(ciphertext)
    const problem = failure(EN.AUTH_STORE_UNAVAILABLE)
    unprotect.mockResolvedValue(problem)
    expect(await createWindowsAuthStoreReader(unprotect)()).toBe(problem)
    expect(unprotect).toHaveBeenCalledExactlyOnceWith(ciphertext)
    expect(fs.stat).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.unexpectedRejection), async () => {
    fs.readFile.mockResolvedValue(Buffer.from([42]))
    const error = fileError('ENOENT')
    unprotect.mockRejectedValue(error)
    await expect(createWindowsAuthStoreReader(unprotect)()).rejects.toBe(error)
    expect(fs.stat).not.toHaveBeenCalled()
  })
})
