import { EventEmitter } from 'node:events'
import { type FileHandle, open } from 'node:fs/promises'
import { devNull } from 'node:os'
import { PassThrough } from 'node:stream'
import { buffer } from 'node:stream/consumers'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { createWslAuthStoreWriter } from '#src/auth/wsl/createWslAuthStoreWriter'
import { wslAuthStoreAttributes } from '#src/auth/wsl/findWslAuthStoreItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createWslAuthStoreWriterSuite } from '#test/cases/unit/auth/wsl/createWslAuthStoreWriter'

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
      locked: { code: 3, signal: null, error: 'locked' },
      failed: { code: 1, signal: null, error: 'unavailable' },
      signaled: { code: null, signal: 'SIGTERM', error: 'unavailable' },
    } as const),
  )('$name', async ({ data: { code, signal, error } }) => {
    const { child } = prepareProcess()
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.emit('close', code, signal)
    expect(await result).toStrictEqual(failure(error))
  })

  it(caseTitle(cases.interruptedInput), async () => {
    const { child } = prepareProcess()
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.stdin.destroy(new Error('input interrupted'))
    child.emit('close', 0)
    expect(await result).toStrictEqual(failure('unavailable'))
  })

  it(caseTitle(cases.closedLock), async () => {
    const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)
    await lock.close()
    expect(await writeRecord(text)).toStrictEqual(failure('unavailable'))
    expect(spawn).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.missingInput), async () => {
    const child = Object.assign(new EventEmitter(), { stdin: null })
    spawn.mockReturnValueOnce(child)
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.emit('close', 0)
    expect(await result).toStrictEqual(failure('unavailable'))
  })

  it(caseTitle(cases.launchError), async () => {
    const { child } = prepareProcess()
    const result = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)(text)
    child.emit('error', new Error('launch failed'))
    child.emit('close', -2)
    expect(await result).toStrictEqual(failure('unavailable'))
  })

  it(caseTitle(cases.spawnException), async () => {
    spawn.mockImplementationOnce(() => {
      throw new Error('unable to launch writer')
    })
    const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath }, lock)
    expect(await writeRecord(text)).toStrictEqual(failure('unavailable'))
  })

  it.each(
    caseRows(cases.unsupported, {
      otherOs: { platform: 'win32', itemPath },
      rootPath: { platform: 'linux', itemPath: '/' },
    }),
  )('$name', async ({ data }) => {
    Object.defineProperty(process, 'platform', { value: data.platform })
    const writeRecord = createWslAuthStoreWriter({ collectionPath, itemPath: data.itemPath }, lock)
    expect(await writeRecord(text)).toStrictEqual(failure('unavailable'))
    expect(spawn).not.toHaveBeenCalled()
  })
})
