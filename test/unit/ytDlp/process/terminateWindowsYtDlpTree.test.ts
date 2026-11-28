// cspell:words taskkill
import { ChildProcess } from 'node:child_process'
import { Readable } from 'node:stream'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { terminateWindowsYtDlpTree } from '#src/ytDlp/process/terminateWindowsYtDlpTree'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { terminateWindowsYtDlpTreeSuite } from '#test/cases/unit/ytDlp/process/terminateWindowsYtDlpTree'

type Child = ReturnType<typeof startYtDlpProcess>
type RunCommand = (
  file: string,
  args: readonly string[],
  options: { shell: boolean; windowsHide: boolean; timeout: number },
  callback: (error: Error | null) => void,
) => void

// Stub only execFile's callback and exercise the real promisify wrapper without running an OS command.
const run = vi.hoisted(() => vi.fn<RunCommand>())
vi.mock('node:child_process', async (loadOriginal) => {
  const { ChildProcess } = await loadOriginal<typeof import('node:child_process')>()
  return { ChildProcess, execFile: run }
})

const originalPlatform = process.platform
const cases = terminateWindowsYtDlpTreeSuite.cases
const systemRoot = 'C:\\Windows'

/**
 * Construct a child handle for Windows tree termination tests.
 *
 * @param pid - Child PID. Omit to represent a child that never started.
 * @returns A child handle with empty readable streams.
 */
const handle = (pid?: number): Child => {
  const stdout = Readable.from([])
  const stderr = Readable.from([])
  const stdio: Child['stdio'] = [null, stdout, stderr, undefined, undefined]
  const child = Object.assign(new ChildProcess(), { stdin: null, stdout, stderr, stdio })
  Object.defineProperty(child, 'pid', { value: pid })
  return child
}

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  vi.stubEnv('SystemRoot', systemRoot)
  run.mockReset()
  run.mockImplementation((_file, _args, _options, callback) => callback(null))
})

afterEach(() => {
  vi.unstubAllEnvs()
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('terminateWindowsYtDlpTree', () => {
  it.each(
    caseRows(cases.dispatch, {
      drive: ['D:\\Windows System', 'D:\\Windows System\\System32\\taskkill.exe', 1],
      share: [
        '\\\\server\\share\\Windows',
        '\\\\server\\share\\Windows\\System32\\taskkill.exe',
        2_147_483_647,
      ],
    } as const),
  )('$name', async ({ data: [root, path, timeout] }) => {
    vi.stubEnv('SystemRoot', root)
    await expect(terminateWindowsYtDlpTree(handle(512), timeout)).resolves.toBe('sent')
    expect(run).toHaveBeenCalledExactlyOnceWith(
      path,
      ['/PID', '512', '/T', '/F'],
      {
        shell: false,
        windowsHide: true,
        timeout,
      },
      expect.any(Function),
    )
  })

  it(caseTitle(cases.absent), async () => {
    await expect(terminateWindowsYtDlpTree(handle(), 1000)).resolves.toBe('absent')
    expect(run).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.exited, { code: [0, null], signal: [null, 'SIGTERM'] } as const))(
    '$name',
    async ({ data: [code, signal] }) => {
      const child = handle(512)
      Object.assign(child, { exitCode: code, signalCode: signal })
      await expect(terminateWindowsYtDlpTree(child, 1000)).resolves.toBe('leader-exited')
      expect(run).not.toHaveBeenCalled()
    },
  )

  it.each(
    caseRows(cases.invalidPid, {
      zero: 0,
      one: 1,
      negative: -1,
      fraction: 1.5,
      unsafe: Number.MAX_SAFE_INTEGER + 1,
    }),
  )('$name', async ({ data: pid }) => {
    await expect(terminateWindowsYtDlpTree(handle(pid), 1000)).rejects.toThrow(RangeError)
    expect(run).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidTime, { zero: 0, negative: -1, fraction: 1.5, overflow: 2_147_483_648 }),
  )('$name', async ({ data: timeout }) => {
    await expect(terminateWindowsYtDlpTree(handle(512), timeout)).rejects.toThrow(RangeError)
    expect(run).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidRoot, {
      missing: undefined,
      relative: 'Windows',
      driveRelative: 'C:Windows',
      rooted: '\\Windows',
    }),
  )('$name', async ({ data: root }) => {
    vi.stubEnv('SystemRoot', root)
    await expect(terminateWindowsYtDlpTree(handle(512), 1000)).rejects.toThrow(
      /absolute Windows system root/,
    )
    expect(run).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.wrongPlatform), async () => {
    Object.defineProperty(process, 'platform', { value: 'linux' })
    await expect(terminateWindowsYtDlpTree(handle(512), 1000)).rejects.toThrow(/requires Windows/)
    expect(run).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.inFlight, {
      success: null,
      status: Object.assign(new Error('command failed'), { code: 128 }),
      timedOut: Object.assign(new Error('command timed out'), { killed: true, signal: 'SIGTERM' }),
    }),
  )('$name', async ({ data: error }) => {
    // Withhold completion and deliver the command result after the PID's parent exits.
    run.mockImplementationOnce(() => undefined)
    const child = handle(512)
    const result = terminateWindowsYtDlpTree(child, 1000)
    const call = run.mock.calls[0]
    if (!call) {
      throw new Error('Expected the command to be dispatched')
    }
    Object.assign(child, { exitCode: 0 })
    call[3](error)
    if (error === null) {
      await expect(result).resolves.toBe('sent')
    } else {
      await expect(result).rejects.toBe(error)
    }
    expect(run).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.startupError), async () => {
    const error = Object.assign(new Error('command not found'), { code: 'ENOENT' })
    run.mockImplementationOnce((_file, _args, _options, callback) => callback(error))
    await expect(terminateWindowsYtDlpTree(handle(512), 1000)).rejects.toBe(error)
  })
})
