import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  findWslAuthStoreItem,
  wslAuthStoreAttributes,
} from '#src/auth/store/wsl/findWslAuthStoreItem'
import { readWslAuthStoreRecord } from '#src/auth/store/wsl/readWslAuthStoreRecord'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readWslAuthStoreRecordSuite } from '#test/cases/unit/auth/store/wsl/readWslAuthStoreRecord'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const { spawn } = vi.hoisted(() => ({
  spawn: vi.fn<(_path: string, _args: string[], _options: object) => EventEmitter>(),
}))
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  spawn,
}))
vi.mock('#src/auth/store/wsl/findWslAuthStoreItem', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/auth/store/wsl/findWslAuthStoreItem')>()),
  findWslAuthStoreItem: vi.fn(),
}))

const cases = readWslAuthStoreRecordSuite.cases
const findItem = vi.mocked(findWslAuthStoreItem)
const location = {
  collectionPath: '/org/freedesktop/secrets/collection/default',
  itemPath: '/org/freedesktop/secrets/item/1',
}
const text = '日本語🎬\n'

/**
 * Configures a helper whose output and termination are controlled by the test.
 *
 * @param complete - Callback scheduled after spawn to emit output and completion.
 * @returns No value.
 */
const prepareProcess = (complete: (child: EventEmitter & { stdout: PassThrough }) => void) => {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough() })
  spawn.mockImplementationOnce(() => {
    setImmediate(() => complete(child))
    return child
  })
}

beforeEach(() => {
  spawn.mockReset()
  findItem.mockReset()
  findItem.mockResolvedValue(success(location))
})

describe('readWslAuthStoreRecord', () => {
  it(caseTitle(cases.read), async () => {
    const bytes = Buffer.from(text)
    prepareProcess((child) => {
      child.stdout.write(bytes.subarray(0, 1))
      child.stdout.end(bytes.subarray(1))
      child.emit('close', 0)
    })

    expect(await readWslAuthStoreRecord()).toStrictEqual(success(text))
    expect(spawn).toHaveBeenCalledExactlyOnceWith(
      '/usr/bin/python3',
      [
        '-I',
        '-B',
        '-c',
        expect.any(String),
        location.collectionPath,
        location.itemPath,
        JSON.stringify(wslAuthStoreAttributes),
      ],
      { stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 },
    )
  })

  it(caseTitle(cases.empty), async () => {
    prepareProcess((child) => {
      child.stdout.end()
      child.emit('close', 0)
    })
    expect(await readWslAuthStoreRecord()).toStrictEqual(success(''))
  })

  it(caseTitle(cases.absent), async () => {
    findItem.mockResolvedValue(success({ ...location, itemPath: null }))
    expect(await readWslAuthStoreRecord()).toStrictEqual(success(null))
    expect(spawn).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.exitFailure, {
      locked: { code: 3, signal: null, name: EN.AUTH_STORE_LOCKED, errorCode: 3203 },
      failed: { code: 1, signal: null, name: EN.AUTH_STORE_UNAVAILABLE, errorCode: 3204 },
      timeout: { code: null, signal: 'SIGTERM', name: EN.AUTH_STORE_UNAVAILABLE, errorCode: 3204 },
    } as const),
  )('$name', async ({ data: { code, signal, name, errorCode } }) => {
    prepareProcess((child) => {
      child.stdout.end(text)
      child.emit('close', code, signal)
    })
    expectAuthFailure(await readWslAuthStoreRecord(), name, errorCode)
  })

  it(caseTitle(cases.launchFailure), async () => {
    prepareProcess((child) => {
      child.emit('error', new Error('process failed to start'))
      child.stdout.end()
      child.emit('close', -2)
    })
    expectAuthFailure(await readWslAuthStoreRecord(), EN.AUTH_STORE_UNAVAILABLE, 3204)
  })

  it(caseTitle(cases.outputFailure), async () => {
    prepareProcess((child) => {
      child.stdout.write(text)
      child.stdout.destroy(new Error('output interrupted'))
      child.emit('close', 0)
    })
    expectAuthFailure(await readWslAuthStoreRecord(), EN.AUTH_STORE_UNAVAILABLE, 3204)
  })

  it(caseTitle(cases.spawnException), async () => {
    spawn.mockImplementationOnce(() => {
      throw new Error('unable to create child')
    })
    expectAuthFailure(await readWslAuthStoreRecord(), EN.AUTH_STORE_UNAVAILABLE, 3204)
  })
})
