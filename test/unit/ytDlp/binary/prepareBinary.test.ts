import { constants } from 'node:fs'
import { access } from 'node:fs/promises'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveBinaryPath } from '#src/ytDlp/binary/resolveBinaryPath'
import { resolveCurrentYtDlpRelease } from '#src/ytDlp/binary/resolveCurrentYtDlpRelease'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { prepareBinarySuite } from '#test/cases/unit/ytDlp/binary/prepareBinary'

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
  vi.mocked(downloadVerifiedBinary).mockResolvedValue(undefined)
  vi.mocked(access).mockResolvedValue(undefined)
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

// 非同期処理の開始・完了をテストが通知する．待ち時間による同期を避ける．
const deferred = <T>() => {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((onSuccess, onError) => {
    resolve = onSuccess
    reject = onError
  })
  return { promise, resolve, reject }
}

const holdDownload = () => {
  const started = deferred<AbortSignal>()
  const finish = deferred<void>()
  vi.mocked(downloadVerifiedBinary).mockImplementationOnce(async (_release, _path, signal) => {
    started.resolve(signal)
    await finish.promise
    signal.throwIfAborted()
  })
  return { started: started.promise, finish }
}

const request = (): Promise<string> => prepareBinary(new AbortController().signal)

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
    await expect(prepareBinary(signal)).resolves.toBe(path)
    expect(resolveCurrentYtDlpRelease).toHaveBeenCalledExactlyOnceWith(signal)
    expect(resolveBinaryPath).toHaveBeenCalledExactlyOnceWith(release)
    expect(checkBinaryChecksum).toHaveBeenCalledExactlyOnceWith(
      path,
      release.sha256,
      expect.any(AbortSignal),
    )
    expect(access).toHaveBeenCalledExactlyOnceWith(path, constants.X_OK)
    if (status === 'verified') {
      await expect(request()).resolves.toBe(path)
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
      await expect(request()).rejects.toThrow(missing === 'release' ? /release/ : /cache path/)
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
    await expect(request()).resolves.toBe(windowsPath)
    expect(access).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.share), async () => {
    const download = holdDownload()
    const callers = [request(), request()]
    await download.started
    download.finish.resolve()
    await expect(Promise.all(callers)).resolves.toEqual([path, path])
    expect(checkBinaryChecksum).toHaveBeenCalledOnce()
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.independent), async () => {
    const download = holdDownload()
    const first = request()
    await download.started
    const secondPath = '/other-cache/yt-dlp'
    vi.mocked(resolveBinaryPath).mockReturnValue(secondPath)
    vi.mocked(checkBinaryChecksum).mockResolvedValue('verified')
    try {
      await expect(request()).resolves.toBe(secondPath)
    } finally {
      download.finish.resolve()
      await first
    }
    expect(checkBinaryChecksum).toHaveBeenCalledTimes(2)
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.leave), async () => {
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
      download.finish.resolve()
      await remaining
    }
    await expect(remaining).resolves.toBe(path)
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.restart), async () => {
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

    // 全員の離脱後も古い転送を保留し，新しい要求が同じ保存先を解決した後で後始末を終える．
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
      download.finish.resolve()
    }
    await expect(next).resolves.toBe(path)
    expect(checkBinaryChecksum).toHaveBeenCalledTimes(2)
    expect(downloadVerifiedBinary).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.failure), async () => {
    const download = holdDownload()
    const error = new Error('download failed')
    const outcomes = Promise.allSettled([request(), request()])
    await download.started
    download.finish.reject(error)
    await expect(outcomes).resolves.toEqual([
      { status: 'rejected', reason: error },
      { status: 'rejected', reason: error },
    ])
    expect(downloadVerifiedBinary).toHaveBeenCalledOnce()
    await expect(request()).resolves.toBe(path)
    expect(downloadVerifiedBinary).toHaveBeenCalledTimes(2)
  })
})
