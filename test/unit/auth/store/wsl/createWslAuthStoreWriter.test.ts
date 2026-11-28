import { EventEmitter } from 'node:events'
import { type FileHandle, open } from 'node:fs/promises'
import { devNull } from 'node:os'
import { PassThrough } from 'node:stream'
import { buffer } from 'node:stream/consumers'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createWslAuthStoreWriter } from '#src/auth/store/wsl/createWslAuthStoreWriter'
import { wslAuthStoreAttributes } from '#src/auth/store/wsl/findWslAuthStoreItem'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWslAuthStoreWriterSuite } from '#test/cases/unit/auth/store/wsl/createWslAuthStoreWriter'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const { spawn } = vi.hoisted(() => ({
  spawn: vi.fn<(_path: string, _args: string[], _options: object) => EventEmitter>(),
}))
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  spawn,
}))

const cases = createWslAuthStoreWriterSuite.cases
const originalPlatform = process.platform
const collectionPath = '/test/collection'
const itemPath = '/test/item'
const text = JSON.stringify({ label: '動画🎬', value: 'example-private-value' })

/**
 * Arranges a mock child to capture the record passed to the WSL writer.
 *
 * @returns The child emitter and a promise for its input bytes, or null on stream failure.
 */
const prepareProcess = () => {
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough() })
  const received = buffer(child.stdin).catch(() => null)
  spawn.mockReturnValueOnce(child)
  return { child, received }
}

let lock: FileHandle

beforeEach(async () => {
  lock = await open(devNull, 'r')
  spawn.mockReset()
  Object.defineProperty(process, 'platform', { value: 'linux' })
})

afterEach(async () => {
  await lock.close()
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('createWslAuthStoreWriter', () => {
  it.each(caseRows(cases.write, { create: null, update: itemPath }))(
    '$name',
    async ({ data: expectedItem }) => {
      const { child, received } = prepareProcess()
      const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath: expectedItem }, lock)
      expect(spawn).not.toHaveBeenCalled()

      const result = writeRecord(text)
      const bytes = Buffer.from(text)
      expect(await received).toEqual(bytes)
      child.emit('close', 0)
      expect(await result).toStrictEqual(success(undefined))
      expect(spawn).toHaveBeenCalledExactlyOnceWith(
        '/usr/bin/python3',
        [
          '-I',
          '-B',
          '-c',
          expect.any(String),
          collectionPath,
          expectedItem ?? '/',
          JSON.stringify(wslAuthStoreAttributes),
          String(bytes.length),
        ],
        { stdio: ['pipe', 'ignore', 'ignore', lock.fd], timeout: 10_000 },
      )
      expect(spawn.mock.calls[0]![1].join(' ')).not.toContain(text)
    },
  )

  it.each(
    caseRows(cases.exitFailure, {
      locked: { code: 3, signal: null, name: EN.AUTH_STORE_LOCKED, errorCode: 3203 },
      failed: { code: 1, signal: null, name: EN.AUTH_STORE_UNAVAILABLE, errorCode: 3204 },
      signaled: { code: null, signal: 'SIGTERM', name: EN.AUTH_STORE_UNAVAILABLE, errorCode: 3204 },
    } as const),
  )('$name', async ({ data: { code, signal, name, errorCode } }) => {
    const { child } = prepareProcess()
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.emit('close', code, signal)
    expectAuthFailure(await result, name, errorCode)
  })

  it(caseTitle(cases.interruptedInput), async () => {
    const { child } = prepareProcess()
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.stdin.destroy(new Error('input interrupted'))
    child.emit('close', 0)
    const error = expectAuthFailure(await result, EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(error.message).not.toContain('input interrupted')
    expect(error.message).not.toContain('example-private-value')
  })

  it(caseTitle(cases.closedLock), async () => {
    const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)
    await lock.close()
    expectAuthFailure(await writeRecord(text), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(spawn).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.missingInput), async () => {
    const child = Object.assign(new EventEmitter(), { stdin: null })
    spawn.mockReturnValueOnce(child)
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.emit('close', 0)
    expectAuthFailure(await result, EN.AUTH_STORE_UNAVAILABLE, 3204)
  })

  it(caseTitle(cases.launchError), async () => {
    const { child } = prepareProcess()
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.emit('error', new Error('launch failed'))
    child.emit('close', -2)
    expectAuthFailure(await result, EN.AUTH_STORE_UNAVAILABLE, 3204)
  })

  it(caseTitle(cases.spawnException), async () => {
    spawn.mockImplementationOnce(() => {
      throw new Error('unable to launch writer')
    })
    const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)
    expectAuthFailure(await writeRecord(text), EN.AUTH_STORE_UNAVAILABLE, 3204)
  })

  it.each(
    caseRows(cases.unsupported, {
      otherOs: { platform: 'win32', itemPath },
      rootPath: { platform: 'linux', itemPath: '/' },
    }),
  )('$name', async ({ data }) => {
    Object.defineProperty(process, 'platform', { value: data.platform })
    const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath: data.itemPath }, lock)
    expectAuthFailure(await writeRecord(text), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(spawn).not.toHaveBeenCalled()
  })
})
