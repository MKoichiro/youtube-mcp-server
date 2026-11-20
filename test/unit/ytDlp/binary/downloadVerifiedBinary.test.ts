import { hash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ReadableStream } from 'node:stream/web'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { downloadVerifiedBinarySuite } from '#test/cases/unit/ytDlp/binary/downloadVerifiedBinary'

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

const savePrevious = async (): Promise<void> => {
  await mkdir(cacheDirectory, { recursive: true })
  await writeFile(binaryPath, previous)
}

const expectPreviousOnly = async (): Promise<void> => {
  expect(await readFile(binaryPath)).toEqual(previous)
  expect(await readdir(cacheDirectory)).toEqual([release.fileName])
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

      await downloadVerifiedBinary(release, binaryPath, signal)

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
    await expect(
      downloadVerifiedBinary(release, binaryPath, new AbortController().signal),
    ).rejects.toThrow(/checksum.*mismatch/)
    await expectPreviousOnly()
  })

  it(caseTitle(cases.httpError), async () => {
    const cancel = vi.fn().mockRejectedValue(new Error('discard failed'))
    fetchMock.mockResolvedValue(
      new Response(new ReadableStream<Uint8Array>({ cancel }), { status: 503 }),
    )
    await expect(
      downloadVerifiedBinary(release, binaryPath, new AbortController().signal),
    ).rejects.toThrow(/HTTP 503/)
    expect(cancel).toHaveBeenCalledOnce()
    expect(await readdir(cacheDirectory)).toEqual([])
  })

  it(caseTitle(cases.missingBody), async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }))
    await expect(
      downloadVerifiedBinary(release, binaryPath, new AbortController().signal),
    ).rejects.toThrow(/response body/i)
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

  it(caseTitle(cases.transferAbort), async () => {
    await savePrevious()
    const controller = new AbortController()
    const reason = new Error('cancelled during download')
    const cancel = vi.fn()
    let delivered = false
    // 読み手が次のチャンクを要求した時点で中止し，タイマーや転送速度に依存しない．
    const stream = new ReadableStream<Uint8Array>(
      {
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
