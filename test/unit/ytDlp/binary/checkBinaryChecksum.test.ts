import { hash } from 'node:crypto'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { checkBinaryChecksumSuite } from '#test/cases/unit/ytDlp/binary/checkBinaryChecksum'

const openFile = vi.hoisted(() => vi.fn())
vi.mock('node:fs/promises', () => ({ open: openFile }))

const cases = checkBinaryChecksumSuite.cases
const binaryPath = '/cache/yt-dlp'
const emptySha256 = hash('sha256', Buffer.alloc(0))

/**
 * Copy bytes read from the current file position to the start of the supplied buffer.
 *
 * @param contents - Bytes exposed by the mock file. Defaults to an empty buffer.
 * @returns Spies for reading, inspecting and closing the handle.
 */
const arrangeFile = (contents = Buffer.alloc(0)) => {
  let position = 0
  const read = vi.fn((buffer: Buffer) => {
    const bytesRead = contents.copy(buffer, 0, position)
    position += bytesRead
    return Promise.resolve({ bytesRead, buffer })
  })
  const stat = vi.fn().mockResolvedValue({ isFile: () => true })
  const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  openFile.mockResolvedValue({ read, stat, [Symbol.asyncDispose]: close })
  return { read, stat, close }
}

beforeEach(() => {
  openFile.mockReset()
})

describe('checkBinaryChecksum', () => {
  it.each(
    caseRows(cases.contents, {
      tail: { empty: false, mutate: false, expected: 'verified' },
      changedTail: { empty: false, mutate: true, expected: 'mismatch' },
      empty: { empty: true, mutate: false, expected: 'verified' },
    } as const),
  )('$name', async ({ data: { empty, mutate, expected } }) => {
    const contents = empty
      ? Buffer.alloc(0)
      : Buffer.concat([Buffer.alloc(64 * 1024, 0x83), Buffer.from([0, 0xfe, 0x7f])])
    const expectedSha256 = hash('sha256', contents)
    if (mutate) {
      contents.writeUInt8(0xff, contents.length - 1)
    }
    const { close } = arrangeFile(contents)

    await expect(
      checkBinaryChecksum(binaryPath, expectedSha256, new AbortController().signal),
    ).resolves.toBe(expected)
    expect(close).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.missing), async () => {
    openFile.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }))
    await expect(
      checkBinaryChecksum(binaryPath, emptySha256, new AbortController().signal),
    ).resolves.toBe('missing')
  })

  it(caseTitle(cases.openError), async () => {
    const error = Object.assign(new Error('open failed'), { code: 'EACCES' })
    openFile.mockRejectedValue(error)
    await expect(
      checkBinaryChecksum(binaryPath, emptySha256, new AbortController().signal),
    ).rejects.toBe(error)
  })

  it(caseTitle(cases.nonFile), async () => {
    const { stat, read, close } = arrangeFile()
    stat.mockResolvedValue({ isFile: () => false })
    await expect(
      checkBinaryChecksum(binaryPath, emptySha256, new AbortController().signal),
    ).rejects.toThrow(/regular file/)
    expect(read).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.ioError, { stat: 'stat', read: 'read', close: 'close' } as const))(
    '$name',
    async ({ data: phase }) => {
      const file = arrangeFile()
      const error = Object.assign(new Error('file operation failed'), {
        code: phase === 'stat' ? 'ENOENT' : 'EIO',
      })
      file[phase].mockRejectedValue(error)
      await expect(
        checkBinaryChecksum(binaryPath, emptySha256, new AbortController().signal),
      ).rejects.toBe(error)
      expect(file.close).toHaveBeenCalledOnce()
    },
  )

  it(caseTitle(cases.preAborted), async () => {
    const reason = new Error('cancelled before open')
    await expect(
      checkBinaryChecksum(binaryPath, emptySha256, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(openFile).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.midAbort, {
      read: 'read',
      readError: 'readError',
      closeError: 'closeError',
    } as const),
  )('$name', async ({ data: phase }) => {
    const controller = new AbortController()
    const reason = new Error('cancelled')
    const ioError = new Error('operation failed')
    const { read, close } = arrangeFile()
    if (phase === 'closeError') {
      close.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.reject(ioError)
      })
    } else {
      read.mockImplementationOnce((buffer) => {
        controller.abort(reason)
        if (phase === 'readError') {
          return Promise.reject(ioError)
        }
        buffer[0] = 1
        return Promise.resolve({ buffer, bytesRead: 1 })
      })
    }
    await expect(checkBinaryChecksum(binaryPath, emptySha256, controller.signal)).rejects.toBe(
      reason,
    )
    expect(read).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })
})
