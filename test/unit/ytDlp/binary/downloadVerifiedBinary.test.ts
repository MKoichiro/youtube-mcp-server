import { hash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ReadableStream } from 'node:stream/web'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import * as checksum from '#src/ytDlp/binary/checkBinaryChecksum'
import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { downloadVerifiedBinarySuite } from '#test/cases/unit/ytDlp/binary/downloadVerifiedBinary'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = downloadVerifiedBinarySuite.cases
const payload = Uint8Array.from([0, 0xfe, 0xff, 0x42])
const previous = Buffer.from('previous content')
const release = {
  ...getYtDlpRelease('yt-dlp_linux'),
  downloadUrl: 'https://example.test/yt-dlp_linux',
  sha256: hash('sha256', payload),
}
const fetchMock = vi.fn<typeof fetch>()
let testDirectory: string
let cacheDirectory: string
let binaryPath: string

beforeEach(async () => {
  testDirectory = await mkdtemp(join(tmpdir(), 'yt-dlp-test-'))
  cacheDirectory = join(testDirectory, 'cache', release.version)
  binaryPath = join(cacheDirectory, release.fileName)
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await rm(testDirectory, { recursive: true, force: true })
})

/**
 * Create the previous version of the executable in the test cache.
 *
 * @returns Resolves when the previous bytes have been saved.
 * @throws Rejects if the cache directory or executable cannot be written.
 */
const savePrevious = async (): Promise<void> => {
  await mkdir(cacheDirectory, { recursive: true })
  await writeFile(binaryPath, previous)
}

/**
 * Check that the cache contains only its previous executable.
 *
 * @returns Resolves once file contents and directory entries have been checked.
 * @throws Rejects on read errors or unexpected cache contents.
 */
const expectPreviousOnly = async (): Promise<void> => {
  expect(await readFile(binaryPath)).toEqual(previous)
  expect(await readdir(cacheDirectory)).toEqual([release.fileName])
}

/**
 * Run the downloader expecting a preparation failure.
 *
 * @returns Resolves to the checked application error.
 * @throws Rejects if the download fails unexpectedly or the error differs from the expected failure.
 */
const expectPreparationFailure = async () => {
  const result = await downloadVerifiedBinary(release, binaryPath, new AbortController().signal)
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe('TRANSCRIPT_PREPARATION_FAILED')
  expect(error.code).toBe(3101)
  expect(error.params).toStrictEqual({})
  return error
}

describe('downloadVerifiedBinary', () => {
  it.each(caseRows(cases.publish, { missing: false, replace: true }))(
    '$name',
    async ({ data: replace }) => {
      if (replace) {
        await savePrevious()
      }
      const { signal } = new AbortController()
      fetchMock.mockResolvedValue(new Response(payload))

      const result = await downloadVerifiedBinary(release, binaryPath, signal)

      expect(result).toStrictEqual({ ok: true, data: undefined })
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(release.downloadUrl, { signal })
      expect(await readFile(binaryPath)).toEqual(Buffer.from(payload))
      expect(await readdir(cacheDirectory)).toEqual([release.fileName])
      if (process.platform !== 'win32') {
        expect((await stat(binaryPath)).mode & 0o777).toBe(0o700)
      }
    },
  )

  it(caseTitle(cases.mismatch), async () => {
    await savePrevious()
    fetchMock.mockResolvedValue(new Response('unexpected bytes'))
    const error = await expectPreparationFailure()
    expect(error.cause).toStrictEqual({ checksumStatus: 'mismatch' })
    await expectPreviousOnly()
  })

  it(caseTitle(cases.missingDownload), async () => {
    await savePrevious()
    fetchMock.mockResolvedValue(new Response(payload))
    using check = vi.spyOn(checksum, 'checkBinaryChecksum')
    check.mockResolvedValueOnce('missing')

    const error = await expectPreparationFailure()
    expect(error.cause).toStrictEqual({ checksumStatus: 'missing' })
    await expectPreviousOnly()
  })

  it(caseTitle(cases.httpError), async () => {
    const cancel = vi.fn().mockRejectedValue(new Error('discard failed'))
    fetchMock.mockResolvedValue(
      new Response(new ReadableStream<Uint8Array>({ cancel }), { status: 503 }),
    )
    const error = await expectPreparationFailure()
    expect(error.cause).toStrictEqual({ httpStatus: 503 })
    expect(cancel).toHaveBeenCalledOnce()
    expect(await readdir(cacheDirectory)).toEqual([])
  })

  it(caseTitle(cases.missingBody), async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }))
    const error = await expectPreparationFailure()
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(await readdir(cacheDirectory)).toEqual([])
  })

  it.each(caseRows(cases.transferError, { fetch: 'fetch', stream: 'stream' } as const))(
    '$name',
    async ({ data: phase }) => {
      await savePrevious()
      const error = new Error('transfer failed')
      if (phase === 'fetch') {
        fetchMock.mockRejectedValue(error)
      } else {
        let delivered = false
        const stream = new ReadableStream<Uint8Array>(
          {
            /**
             * Feed a chunk and then fail the fixture stream.
             *
             * @param controller - Stream controller used to enqueue the payload or report the error.
             * @returns No value. Advances the simulated download.
             */
            pull(controller) {
              if (delivered) {
                controller.error(error)
              } else {
                delivered = true
                controller.enqueue(payload)
              }
            },
          },
          { highWaterMark: 0 },
        )
        fetchMock.mockResolvedValue(new Response(stream))
      }
      await expect(
        downloadVerifiedBinary(release, binaryPath, new AbortController().signal),
      ).rejects.toBe(error)
      await expectPreviousOnly()
    },
  )

  it(caseTitle(cases.renameError), async () => {
    await mkdir(binaryPath, { recursive: true })
    await writeFile(join(binaryPath, 'keep'), previous)
    fetchMock.mockResolvedValue(new Response(payload))
    await expect(
      downloadVerifiedBinary(release, binaryPath, new AbortController().signal),
    ).rejects.toThrow()
    expect(await readdir(cacheDirectory)).toEqual([release.fileName])
    expect(await readFile(join(binaryPath, 'keep'))).toEqual(previous)
  })

  it(caseTitle(cases.preAbort), async () => {
    const reason = new Error('cancelled before download')
    await expect(
      downloadVerifiedBinary(release, binaryPath, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await readdir(testDirectory)).toEqual([])
  })

  it(caseTitle(cases.httpAbort), async () => {
    await savePrevious()
    const controller = new AbortController()
    const reason = new Error('cancelled while discarding the response')
    const cancel = vi.fn(() => controller.abort(reason))
    fetchMock.mockResolvedValue(
      new Response(new ReadableStream<Uint8Array>({ cancel }), { status: 503 }),
    )
    await expect(downloadVerifiedBinary(release, binaryPath, controller.signal)).rejects.toBe(
      reason,
    )
    expect(cancel).toHaveBeenCalledOnce()
    await expectPreviousOnly()
  })

  it(caseTitle(cases.transferAbort), async () => {
    await savePrevious()
    const controller = new AbortController()
    const reason = new Error('cancelled during download')
    const cancel = vi.fn()
    let delivered = false
    // Cancel when the reader requests its next chunk to keep the test independent of timers and transfer speed.
    const stream = new ReadableStream<Uint8Array>(
      {
        /**
         * Cancel the request on the pull after the first chunk.
         *
         * @param source - Stream controller receiving the initial payload.
         * @returns No value. Advances the stream or aborts the download.
         */
        pull(source) {
          if (delivered) {
            controller.abort(reason)
          } else {
            delivered = true
            source.enqueue(payload)
          }
        },
        cancel,
      },
      { highWaterMark: 0 },
    )
    fetchMock.mockResolvedValue(new Response(stream))
    await expect(downloadVerifiedBinary(release, binaryPath, controller.signal)).rejects.toBe(
      reason,
    )
    expect(cancel).toHaveBeenCalledOnce()
    await expectPreviousOnly()
  })
})
