import { EventEmitter } from 'node:events'
import { constants } from 'node:fs'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acquireWslAuthStoreWriteLock } from '#src/auth/store/wsl/acquireWslAuthStoreWriteLock'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { acquireWslAuthStoreWriteLockSuite } from '#test/cases/unit/auth/store/wsl/acquireWslAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const mocks = vi.hoisted(() => ({
  userInfo: vi.fn(),
  mkdir: vi.fn(),
  open: vi.fn(),
  spawn: vi.fn<(_path: string, _args: string[], _options: object) => EventEmitter>(),
}))
vi.mock('node:os', () => ({ userInfo: mocks.userInfo }))
vi.mock('node:fs/promises', () => ({ mkdir: mocks.mkdir, open: mocks.open }))
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }))

const cases = acquireWslAuthStoreWriteLockSuite.cases
const originalPlatform = process.platform
const account = { uid: 1001, homedir: '/home/example' }
const directory = join(account.homedir, '.local', 'state', 'youtube-mcp-server', 'auth-write-lock')
const handle = { fd: 47, stat: vi.fn(), close: vi.fn() }

/**
 * Arranges a helper process whose outcome the test controls.
 *
 * @param finish - Callback scheduled to emit the helper's result after startup.
 * @returns No value.
 */
const mockHelper = (finish: (child: EventEmitter) => void) => {
  mocks.spawn.mockImplementationOnce(() => {
    const child = new EventEmitter()
    queueMicrotask(() => finish(child))
    return child
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  Object.defineProperty(process, 'platform', { value: 'linux' })
  mocks.userInfo.mockReturnValue(account)
  mocks.open.mockResolvedValue(handle)
  handle.stat.mockResolvedValue({ uid: account.uid, mode: 0o40700 })
  handle.close.mockResolvedValue(undefined)
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
  vi.unstubAllEnvs()
})

describe('acquireWslAuthStoreWriteLock', () => {
  it(caseTitle(cases.owner), async () => {
    vi.stubEnv('HOME', '/home/elsewhere')
    vi.stubEnv('XDG_STATE_HOME', '/other/state')
    mockHelper((child) => child.emit('close', 0))
    const result = await acquireWslAuthStoreWriteLock()

    expect(mocks.mkdir).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, mode: 0o700 })
    expect(mocks.open).toHaveBeenCalledExactlyOnceWith(
      directory,
      constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW,
    )
    expect(mocks.spawn).toHaveBeenCalledExactlyOnceWith(
      '/usr/bin/flock',
      ['--exclusive', '--timeout', '30', '3'],
      { stdio: ['ignore', 'ignore', 'ignore', handle.fd] },
    )
    expect(result.ok && result.data).toBe(handle)
    expect(handle.close).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.environment, {
      platform: () => Object.defineProperty(process, 'platform', { value: 'win32' }),
      account: () =>
        mocks.userInfo.mockImplementationOnce(() => {
          throw new Error('account unavailable')
        }),
      relative: () => mocks.userInfo.mockReturnValueOnce({ ...account, homedir: 'relative' }),
    }),
  )('$name', async ({ data: prepare }) => {
    prepare()
    expectAuthFailure(await acquireWslAuthStoreWriteLock(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(mocks.mkdir).not.toHaveBeenCalled()
    expect(mocks.open).not.toHaveBeenCalled()
    expect(mocks.spawn).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.directory, {
      mkdir: () => mocks.mkdir.mockRejectedValueOnce(new Error('mkdir failed')),
      open: () => mocks.open.mockRejectedValueOnce(new Error('open failed')),
    }),
  )('$name', async ({ data: prepare }) => {
    prepare()
    expectAuthFailure(await acquireWslAuthStoreWriteLock(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(handle.close).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.identity, {
      stat: () => handle.stat.mockRejectedValueOnce(new Error('stat failed')),
      owner: () => handle.stat.mockResolvedValueOnce({ uid: account.uid + 1, mode: 0o40700 }),
      group: () => handle.stat.mockResolvedValueOnce({ uid: account.uid, mode: 0o40710 }),
      other: () => handle.stat.mockResolvedValueOnce({ uid: account.uid, mode: 0o40701 }),
    }),
  )('$name', async ({ data: prepare }) => {
    prepare()
    expectAuthFailure(await acquireWslAuthStoreWriteLock(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(handle.close).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.helper, {
      contention: () => mockHelper((child) => child.emit('close', 1)),
      signal: () => mockHelper((child) => child.emit('close', null, 'SIGTERM')),
      launch: () => mockHelper((child) => child.emit('error', new Error('cannot start'))),
      exception: () =>
        mocks.spawn.mockImplementationOnce(() => {
          throw new Error('spawn failed')
        }),
    }),
  )('$name', async ({ data: prepare }) => {
    prepare()
    expectAuthFailure(await acquireWslAuthStoreWriteLock(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(handle.close).toHaveBeenCalledOnce()
  })
})
