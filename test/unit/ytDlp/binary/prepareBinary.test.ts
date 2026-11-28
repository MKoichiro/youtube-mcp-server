import { constants } from 'node:fs'
import { access } from 'node:fs/promises'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveBinaryPath } from '#src/ytDlp/binary/resolveBinaryPath'
import { resolveCurrentYtDlpRelease } from '#src/ytDlp/binary/resolveCurrentYtDlpRelease'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { prepareBinarySuite } from '#test/cases/unit/ytDlp/binary/prepareBinary'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('node:fs/promises', () => ({ access: vi.fn() }))
vi.mock('#src/ytDlp/binary/checkBinaryChecksum', () => ({ checkBinaryChecksum: vi.fn() }))
vi.mock('#src/ytDlp/binary/downloadVerifiedBinary', () => ({ downloadVerifiedBinary: vi.fn() }))
vi.mock('#src/ytDlp/binary/resolveBinaryPath', () => ({ resolveBinaryPath: vi.fn() }))
vi.mock('#src/ytDlp/binary/resolveCurrentYtDlpRelease', () => ({
  resolveCurrentYtDlpRelease: vi.fn(),
}))

const cases = prepareBinarySuite.cases
const release = getYtDlpRelease('yt-dlp_linux')
const path = '/cache/yt-dlp'
const originalPlatform = process.platform

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  vi.resetAllMocks()
  vi.mocked(resolveCurrentYtDlpRelease).mockResolvedValue(release)
  vi.mocked(resolveBinaryPath).mockReturnValue(path)
  vi.mocked(checkBinaryChecksum).mockResolvedValue('missing')
  vi.mocked(downloadVerifiedBinary).mockResolvedValue(success(undefined))
  vi.mocked(access).mockResolvedValue(undefined)
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

/**
 * Signal asynchronous start and completion explicitly instead of synchronizing with delays.
 *
 * @returns The pending promise and its resolve and reject functions.
 */
const deferred = <T>() => {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((onSuccess, onError) => {
    resolve = onSuccess
    reject = onError
  })
  return { promise, resolve, reject }
}

/**
 * Hold the next verified download until the test releases it.
 *
 * @returns Its start notification carrying the abort signal and controls for the pending result.
 */
const holdDownload = () => {
  const started = deferred<AbortSignal>()
  const finish = deferred<Result<void>>()
  vi.mocked(downloadVerifiedBinary).mockImplementationOnce((_release, _path, signal) => {
    started.resolve(signal)
    return finish.promise
  })
  return { started: started.promise, finish }
}

/**
 * Request binary preparation with a fresh signal.
 *
 * @returns Resolves with the prepared path or a preparation failure result.
 * @throws Rejects if preparation raises an unexpected error.
 */
const request = () => prepareBinary(new AbortController().signal)

describe('prepareBinary', () => {
  it.each(
    caseRows(cases.cache, {
      verified: 'verified',
      missing: 'missing',
      mismatch: 'mismatch',
    } as const),
  )('$name', async ({ data: status }) => {
    vi.mocked(checkBinaryChecksum).mockResolvedValue(status)
    const { signal } = new AbortController()
    await expect(prepareBinary(signal)).resolves.toStrictEqual(success(path))
    expect(resolveCurrentYtDlpRelease).toHaveBeenCalledExactlyOnceWith(signal)
    expect(resolveBinaryPath).toHaveBeenCalledExactlyOnceWith(release)
    expect(checkBinaryChecksum).toHaveBeenCalledExactlyOnceWith(
      path,
      release.sha256,
      expect.any(AbortSignal),
    )
    expect(access).toHaveBeenCalledExactlyOnceWith(path, constants.X_OK)
    if (status === 'verified') {
      await expect(request()).resolves.toStrictEqual(success(path))
      expect(checkBinaryChecksum).toHaveBeenCalledTimes(2)
      expect(downloadVerifiedBinary).not.toHaveBeenCalled()
    } else {
      const sharedSignal = vi.mocked(checkBinaryChecksum).mock.calls[0]?.[2]
      expect(sharedSignal).not.toBe(signal)
      expect(downloadVerifiedBinary).toHaveBeenCalledExactlyOnceWith(release, path, sharedSignal)
    }
  })

  it.each(caseRows(cases.environment, { release: 'release', path: 'path' } as const))(
    '$name',
    async ({ data: missing }) => {
      if (missing === 'release') {
        vi.mocked(resolveCurrentYtDlpRelease).mockResolvedValue(undefined)
      } else {
        vi.mocked(resolveBinaryPath).mockReturnValue(undefined)
      }
      const error = expectFailureResult(await request())
      expect(error).toBeInstanceOf(AppError)
      expect(error.name).toBe('TRANSCRIPT_PREPARATION_FAILED')
      expect(error.code).toBe(3101)
      expect(error.params).toStrictEqual({})
      expect(Object.hasOwn(error, 'cause')).toBe(false)
      expect(access).not.toHaveBeenCalled()
      expect(checkBinaryChecksum).not.toHaveBeenCalled()
      expect(downloadVerifiedBinary).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.preAbort), async () => {
    const reason = new Error('cancelled before checksum')
    const controller = new AbortController()
    const selected = deferred<typeof release>()
    vi.mocked(resolveCurrentYtDlpRelease).mockReturnValue(selected.promise)
    const result = prepareBinary(controller.signal)
    controller.abort(reason)
    selected.resolve(release)
    await expect(result).rejects.toBe(reason)
    expect(resolveCurrentYtDlpRelease).toHaveBeenCalledWith(controller.signal)
    expect(checkBinaryChecksum).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.accessError), async () => {
    const error = new Error('execute permission denied')
    vi.mocked(checkBinaryChecksum).mockResolvedValue('verified')
    vi.mocked(access).mockRejectedValue(error)
    await expect(request()).rejects.toBe(error)
    expect(downloadVerifiedBinary).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.windows), async () => {
    Object.defineProperty(process, 'platform', { value: 'win32' })
    const windowsRelease = getYtDlpRelease('yt-dlp.exe')
    const windowsPath = 'C:\\cache\\yt-dlp.exe'
    vi.mocked(resolveCurrentYtDlpRelease).mockResolvedValue(windowsRelease)
    vi.mocked(resolveBinaryPath).mockReturnValue(windowsPath)
    vi.mocked(checkBinaryChecksum).mockResolvedValue('verified')
    await expect(request()).resolves.toStrictEqual(success(windowsPath))
    expect(access).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.share), async () => {
    const download = holdDownload()
    const callers = [request(), request()]
    await download.started
    download.finish.resolve(success(undefined))
    await expect(Promise.all(callers)).resolves.toStrictEqual([success(path), success(path)])
    expect(checkBinaryChecksum).toHaveBeenCalledOnce()
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.sharedDownloadFailure), async () => {
    const download = holdDownload()
    const callers = [request(), request()]
    await download.started
    const failed = failure('TRANSCRIPT_PREPARATION_FAILED', { cause: { httpStatus: 503 } })
    download.finish.resolve(failed)

    const [first, second] = await Promise.all(callers)
    expect(first).toBe(failed)
    expect(second).toBe(failed)
    expect(checkBinaryChecksum).toHaveBeenCalledOnce()
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
    expect(access).not.toHaveBeenCalled()

    await expect(request()).resolves.toStrictEqual(success(path))
    expect(checkBinaryChecksum).toHaveBeenCalledTimes(2)
    expect(downloadVerifiedBinary).toHaveBeenCalledTimes(2)
    expect(access).toHaveBeenCalledExactlyOnceWith(path, constants.X_OK)
  })

  it(caseTitle(cases.independent), async () => {
    const download = holdDownload()
    const first = request()
    await download.started
    const secondPath = '/other-cache/yt-dlp'
    vi.mocked(resolveBinaryPath).mockReturnValue(secondPath)
    vi.mocked(checkBinaryChecksum).mockResolvedValue('verified')
    try {
      await expect(request()).resolves.toStrictEqual(success(secondPath))
    } finally {
      download.finish.resolve(success(undefined))
      await first
    }
    expect(checkBinaryChecksum).toHaveBeenCalledTimes(2)
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
  })

  it.each([
    { name: caseTitle(cases.leave), failed: false },
    { name: caseTitle(cases.leaveBeforeFailure), failed: true },
  ])('$name', async ({ failed }) => {
    const outcome = failed
      ? failure('TRANSCRIPT_PREPARATION_FAILED', { cause: { checksumStatus: 'mismatch' } })
      : success(undefined)
    const download = holdDownload()
    const first = new AbortController()
    const other = new AbortController()
    const leaving = prepareBinary(first.signal)
    const remaining = prepareBinary(other.signal)
    const shared = await download.started
    const reason = new Error('first caller cancelled')
    first.abort(reason)
    try {
      await expect(leaving).rejects.toBe(reason)
      expect(shared).not.toBe(first.signal)
      expect(shared).not.toBe(other.signal)
      expect(shared.aborted).toBe(false)
    } finally {
      download.finish.resolve(outcome)
      await remaining
    }
    if (outcome.ok) {
      await expect(remaining).resolves.toStrictEqual(success(path))
    } else {
      await expect(remaining).resolves.toBe(outcome)
      expect(access).not.toHaveBeenCalled()
    }
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
  })

  it.each([
    { name: caseTitle(cases.restart), lateFailure: false },
    { name: caseTitle(cases.restartAfterFailure), lateFailure: true },
  ])('$name', async ({ lateFailure }) => {
    const download = holdDownload()
    const first = new AbortController()
    const second = new AbortController()
    const callers = [prepareBinary(first.signal), prepareBinary(second.signal)]
    const shared = await download.started
    const firstReason = new Error('first caller cancelled')
    const secondReason = new Error('second caller cancelled')
    first.abort(firstReason)
    second.abort(secondReason)
    const outcomes = await Promise.allSettled(callers)
    expect(outcomes).toEqual([
      { status: 'rejected', reason: firstReason },
      { status: 'rejected', reason: secondReason },
    ])
    expect(shared.aborted).toBe(true)

    // Keep the old transfer pending after everyone leaves and finish cleanup after a new request resolves the same destination.
    const arrived = deferred<void>()
    vi.mocked(resolveBinaryPath).mockImplementationOnce(() => {
      arrived.resolve()
      return path
    })
    const next = request()
    await arrived.promise
    try {
      expect(checkBinaryChecksum).toHaveBeenCalledOnce()
    } finally {
      if (lateFailure) {
        download.finish.resolve(failure('TRANSCRIPT_PREPARATION_FAILED'))
      } else {
        download.finish.reject(new Error('shared download cancelled'))
      }
    }
    await expect(next).resolves.toStrictEqual(success(path))
    expect(checkBinaryChecksum).toHaveBeenCalledTimes(2)
    expect(downloadVerifiedBinary).toHaveBeenCalledTimes(2)
    expect(access).toHaveBeenCalledExactlyOnceWith(path, constants.X_OK)
  })

  it(caseTitle(cases.failure), async () => {
    const download = holdDownload()
    const error = new Error('download failed')
    const first = request()
    const second = request()
    await download.started
    download.finish.reject(error)
    await Promise.all([expect(first).rejects.toBe(error), expect(second).rejects.toBe(error)])
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
    await expect(request()).resolves.toStrictEqual(success(path))
    expect(downloadVerifiedBinary).toHaveBeenCalledTimes(2)
  })
})
