import { EventEmitter } from 'node:events'
import { win32 } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acquireWindowsAuthStoreWriteLock } from '#src/auth/store/windows/acquireWindowsAuthStoreWriteLock'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { acquireWindowsAuthStoreWriteLockSuite } from '#test/cases/unit/auth/store/windows/acquireWindowsAuthStoreWriteLock'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

type PipeOptions = { path: string; exclusive: boolean }
const mocks = vi.hoisted(() => ({
  stat: vi.fn<
    (
      path: string,
      options?: { bigint: true },
    ) => Promise<{
      isDirectory(): boolean
      dev: bigint
      ino: bigint
    }>
  >(),
  mkdir: vi.fn(),
  createServer: vi.fn<(onConnect: (socket: { destroy(): void }) => void) => EventEmitter>(),
  delay: vi.fn<(ms: number) => Promise<void>>(),
}))
vi.mock('node:fs/promises', () => ({ stat: mocks.stat, mkdir: mocks.mkdir }))
vi.mock('node:net', () => ({ createServer: mocks.createServer }))
vi.mock('node:timers/promises', () => ({ setTimeout: mocks.delay }))

const cases = acquireWindowsAuthStoreWriteLockSuite.cases
const originalPlatform = process.platform
const root = 'C:\\Users\\Example\\AppData\\Local'
const directory = win32.join(root, 'youtube-mcp-server', 'auth')
const entry = { isDirectory: () => true, dev: 1n, ino: 3n }
const bind = vi.fn<(options: PipeOptions) => string | undefined>()
const close = vi.fn<() => Promise<void>>()

beforeEach(() => {
  vi.resetAllMocks()
  Object.defineProperty(process, 'platform', { value: 'win32' })
  mocks.stat.mockResolvedValue(entry)
  mocks.createServer.mockImplementation(() => {
    const server = new EventEmitter()
    return Object.assign(server, {
      listen: (options: PipeOptions, ready: () => void) => {
        const code = bind(options)
        if (code === undefined) {
          ready()
        } else {
          server.emit('error', Object.assign(new Error(code), { code }))
        }
      },
      [Symbol.asyncDispose]: close,
    })
  })
  close.mockResolvedValue(undefined)
  let elapsed = 0
  vi.spyOn(performance, 'now').mockImplementation(() => elapsed)
  mocks.delay.mockImplementation((ms) => {
    elapsed += ms
    return Promise.resolve()
  })
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
  vi.restoreAllMocks()
})

describe('acquireWindowsAuthStoreWriteLock', () => {
  it(caseTitle(cases.owner), async () => {
    const result = await acquireWindowsAuthStoreWriteLock(root)
    expect(mocks.stat.mock.calls).toStrictEqual([[root], [directory, { bigint: true }]])
    expect(mocks.mkdir).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true })
    expect(bind).toHaveBeenCalledExactlyOnceWith({
      path: '\\\\.\\pipe\\youtube-mcp-server-auth-1-3',
      exclusive: true,
    })
    const socket = { destroy: vi.fn() }
    mocks.createServer.mock.calls[0]?.[0](socket)
    expect(socket.destroy).toHaveBeenCalledOnce()
    expect(close).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
    if (result.ok) {
      await result.data[Symbol.asyncDispose]()
    }
    expect(close).toHaveBeenCalledOnce()
    expect(mocks.delay).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.directoryIdentity), async () => {
    for (const [path, identity] of [
      [root, entry],
      [root.toUpperCase(), entry],
      ['D:\\Alternate', { ...entry, dev: 2n }],
      ['C:\\Alternate', { ...entry, ino: 4n }],
    ] as const) {
      mocks.stat.mockResolvedValueOnce(entry).mockResolvedValueOnce(identity)
      const result = await acquireWindowsAuthStoreWriteLock(path)
      expect(result.ok).toBe(true)
      if (result.ok) {
        await result.data[Symbol.asyncDispose]()
      }
    }
    const paths = bind.mock.calls.map(([options]) => options.path)
    expect(paths).toHaveLength(4)
    expect(paths[1]).toBe(paths[0])
    expect(new Set(paths).size).toBe(3)
  })

  it(caseTitle(cases.contention), async () => {
    bind.mockReturnValueOnce('EADDRINUSE')
    const result = await acquireWindowsAuthStoreWriteLock(root)
    expect(result.ok).toBe(true)
    if (result.ok) {
      await result.data[Symbol.asyncDispose]()
    }
    expect(mocks.delay).toHaveBeenCalledExactlyOnceWith(100)
    expect(bind).toHaveBeenCalledTimes(2)
    expect(bind.mock.calls[1]).toStrictEqual(bind.mock.calls[0])
    expect(close).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.timeout), async () => {
    bind.mockReturnValue('EADDRINUSE')
    expectAuthFailure(await acquireWindowsAuthStoreWriteLock(root), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(performance.now()).toBe(30_000)
    expect(bind).toHaveBeenCalledTimes(300)
    expect(close).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.unsupported, {
      platform: { platform: 'linux', path: root },
      relative: { platform: 'win32', path: 'relative' },
    }),
  )('$name', async ({ data }) => {
    Object.defineProperty(process, 'platform', { value: data.platform })
    expectAuthFailure(
      await acquireWindowsAuthStoreWriteLock(data.path),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(mocks.stat).not.toHaveBeenCalled()
    expect(mocks.mkdir).not.toHaveBeenCalled()
    expect(mocks.createServer).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.storage, {
      root: () => mocks.stat.mockRejectedValueOnce(new Error('missing root')),
      regularFile: () => mocks.stat.mockResolvedValueOnce({ ...entry, isDirectory: () => false }),
      createDirectory: () => mocks.mkdir.mockRejectedValueOnce(new Error('cannot create')),
      identity: () =>
        mocks.stat.mockResolvedValueOnce(entry).mockRejectedValueOnce(new Error('no identity')),
    }),
  )('$name', async ({ data: fail }) => {
    fail()
    expectAuthFailure(await acquireWindowsAuthStoreWriteLock(root), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(mocks.createServer).not.toHaveBeenCalled()
    expect(mocks.delay).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.bindFailure), async () => {
    bind.mockReturnValueOnce('EACCES')
    expectAuthFailure(await acquireWindowsAuthStoreWriteLock(root), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(bind).toHaveBeenCalledOnce()
    expect(mocks.delay).not.toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
  })
})
