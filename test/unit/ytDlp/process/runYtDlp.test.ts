import { ChildProcess, spawn } from 'node:child_process'
import { PassThrough } from 'node:stream'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { observeYtDlpProcess } from '#src/ytDlp/process/observeYtDlpProcess'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { signalRunningYtDlpGroup } from '#src/ytDlp/process/signalRunningYtDlpGroup'
import { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { terminateWindowsYtDlpTree } from '#src/ytDlp/process/terminateWindowsYtDlpTree'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runYtDlpSuite } from '#test/cases/unit/ytDlp/process/runYtDlp'

vi.mock('#src/ytDlp/process/startYtDlpProcess', () => ({ startYtDlpProcess: vi.fn() }))
vi.mock('#src/ytDlp/process/observeYtDlpProcess', { spy: true })
vi.mock('#src/ytDlp/process/signalRunningYtDlpGroup', () => ({ signalRunningYtDlpGroup: vi.fn() }))
vi.mock('#src/ytDlp/process/terminateWindowsYtDlpTree', () => ({
  terminateWindowsYtDlpTree: vi.fn(),
}))

type Delay = (ms: number, value: boolean, options: { signal: AbortSignal }) => Promise<boolean>
const delay = vi.hoisted(() => vi.fn<Delay>())
vi.mock('node:timers/promises', () => ({ setTimeout: delay }))

const cases = runYtDlpSuite.cases
const originalPlatform = process.platform
const binaryPath = '/cache/yt-dlp'
const args = ['--list-subs']
const limits = { stdoutBytes: 12, stderrBytes: 12 }
/**
 * Run the command using the fixture's executable, arguments and limits.
 *
 * @param signal - Signal to forward to the command.
 * @returns The execution handle with separate result and cleanup promises.
 * @throws If the signal is already aborted or startup fails synchronously.
 */
const start = (signal: AbortSignal) => runYtDlp(binaryPath, args, limits, signal)

/**
 * Stub the child process started by the runner.
 *
 * @returns The child and a function simulating its streams and process closing.
 */
const arrangeChild = () => {
  const stdout = new PassThrough()
  const stderr = new PassThrough()
  const stdio: ReturnType<typeof startYtDlpProcess>['stdio'] = [
    null,
    stdout,
    stderr,
    undefined,
    undefined,
  ]
  const child = Object.assign(new ChildProcess(), { stdin: null, stdout, stderr, stdio })
  vi.mocked(startYtDlpProcess).mockReturnValue(child)
  /**
   * End both mock streams and notify process observers.
   *
   * @returns No value. Emits close with SIGTERM.
   */
  const close = () => {
    stdout.end()
    stderr.end()
    child.emit('close', null, 'SIGTERM')
  }
  return { child, close }
}

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  vi.mocked(startYtDlpProcess).mockReset()
  vi.mocked(signalRunningYtDlpGroup).mockReset().mockReturnValue('sent')
  vi.mocked(terminateWindowsYtDlpTree).mockReset()
  // Simulate timer cancellation when close wins without waiting for wall time.
  delay.mockReset().mockImplementation(
    (_ms, _value, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('timer cleared')), { once: true })
      }),
  )
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('runYtDlp', () => {
  it(caseTitle(cases.preAbort), () => {
    const reason = new Error('already cancelled')
    const invoke = vi.fn(() => start(AbortSignal.abort(reason)))
    expect(invoke).toThrow(reason)
    expect(invoke.mock.results[0]?.value).toBe(reason)
    expect(startYtDlpProcess).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.completed, { success: 0, nonzero: 7 }))(
    '$name',
    async ({ data: code }) => {
      // Substitute a local Node.js process that writes output and exits immediately for yt-dlp.
      vi.mocked(startYtDlpProcess).mockImplementationOnce(() =>
        spawn(
          process.execPath,
          [
            '-e',
            `process.stdout.write('result'); process.stderr.write('diagnostic'); process.exitCode = ${code}`,
          ],
          { stdio: ['ignore', 'pipe', 'pipe'] },
        ),
      )
      const controller = new AbortController()
      const running = start(controller.signal)
      await expect(running.result).resolves.toEqual({
        exitCode: code,
        exitSignal: null,
        stdout: 'result',
        stderr: 'diagnostic',
      })
      controller.abort()
      await expect(running.cleanup).resolves.toEqual({ status: 'closed' })
      expect(startYtDlpProcess).toHaveBeenCalledExactlyOnceWith(binaryPath, args)
      expect(signalRunningYtDlpGroup).not.toHaveBeenCalled()
      expect(terminateWindowsYtDlpTree).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.race), async () => {
    const { close } = arrangeChild()
    const status = { exitCode: 0, exitSignal: null, processError: undefined }
    vi.mocked(observeYtDlpProcess).mockReturnValueOnce({
      closed: Promise.resolve(status),
      result: Promise.resolve({ exitCode: 0, exitSignal: null, stdout: 'done', stderr: '' }),
    })
    vi.mocked(signalRunningYtDlpGroup).mockReturnValue('leader-exited')
    const controller = new AbortController()
    const reason = new Error('cancelled while settling')
    const running = start(controller.signal)
    controller.abort(reason)
    close()
    await expect(running.result).rejects.toBe(reason)
    await expect(running.cleanup).resolves.toEqual({ status: 'closed' })
  })

  it(caseTitle(cases.overflow), async () => {
    const { child, close } = arrangeChild()
    const running = start(new AbortController().signal)
    const cleaned = vi.fn()
    void running.cleanup.then(cleaned)
    child.stdout.write(Buffer.alloc(limits.stdoutBytes + 1))
    await expect(running.result).rejects.toThrow(/stdout exceeded 12 bytes/)
    expect(cleaned).not.toHaveBeenCalled()
    expect(signalRunningYtDlpGroup).toHaveBeenCalledExactlyOnceWith(child, 'SIGTERM')
    close()
    await expect(running.cleanup).resolves.toEqual({ status: 'closed' })
    expect(signalRunningYtDlpGroup).toHaveBeenCalledOnce()
    expect(child.stdout.destroyed).toBe(true)
    expect(child.stderr.destroyed).toBe(true)
    expect(delay.mock.calls[0]?.[2].signal.aborted).toBe(true)
  })

  it(caseTitle(cases.escalation), async () => {
    const { child, close } = arrangeChild()
    let expire!: () => void
    delay.mockImplementationOnce(
      (_ms, value) =>
        new Promise((resolve) => {
          expire = () => resolve(value)
        }),
    )
    vi.mocked(signalRunningYtDlpGroup).mockImplementation((_child, signal) => {
      if (signal === 'SIGKILL') {
        close()
      }
      return 'sent'
    })
    const controller = new AbortController()
    const reason = new Error('deadline')
    const running = start(controller.signal)
    controller.abort(reason)
    await expect(running.result).rejects.toBe(reason)
    expect(signalRunningYtDlpGroup).toHaveBeenCalledExactlyOnceWith(child, 'SIGTERM')
    expect(delay.mock.calls[0]?.[0]).toBe(500)
    expire()
    await expect(running.cleanup).resolves.toEqual({ status: 'closed' })
    expect(signalRunningYtDlpGroup).toHaveBeenNthCalledWith(2, child, 'SIGKILL')
    expect(delay.mock.calls[1]?.[0]).toBe(2000)
  })

  it(caseTitle(cases.lostLeader), async () => {
    const { child } = arrangeChild()
    delay.mockResolvedValueOnce(false)
    vi.mocked(signalRunningYtDlpGroup)
      .mockReturnValueOnce('sent')
      .mockReturnValueOnce('leader-exited')
    const controller = new AbortController()
    const reason = new Error('cancel')
    const running = start(controller.signal)
    controller.abort(reason)
    await expect(running.result).rejects.toBe(reason)
    await expect(running.cleanup).resolves.toMatchObject({
      status: 'unconfirmed',
      cause: new Error('yt-dlp exited before forced group termination could be requested'),
    })
    expect(child.stdout.destroyed && child.stderr.destroyed).toBe(true)
  })

  it(caseTitle(cases.noClose), async () => {
    arrangeChild()
    vi.mocked(signalRunningYtDlpGroup).mockReturnValue('absent')
    delay.mockResolvedValueOnce(false)
    const controller = new AbortController()
    const reason = new Error('cancel')
    const running = start(controller.signal)
    controller.abort(reason)
    await expect(running.result).rejects.toBe(reason)
    await expect(running.cleanup).resolves.toMatchObject({
      status: 'unconfirmed',
      cause: new Error('Could not confirm yt-dlp process closure'),
    })
    expect(delay.mock.calls.map(([ms]) => ms)).toEqual([2000])
    expect(signalRunningYtDlpGroup).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.launchError), async () => {
    const { child, close } = arrangeChild()
    vi.mocked(signalRunningYtDlpGroup).mockReturnValue('absent')
    const cause = Object.assign(new Error('launch failed'), { code: 'ENOENT' })
    const running = start(new AbortController().signal)
    child.emit('error', cause)
    close()
    await expect(running.result).rejects.toBe(cause)
    await expect(running.cleanup).resolves.toEqual({ status: 'closed' })
  })

  it.each(caseRows(cases.windows, { closed: true, rejected: false }))(
    '$name',
    async ({ data: success }) => {
      Object.defineProperty(process, 'platform', { value: 'win32' })
      const { child, close } = arrangeChild()
      const stopFailure = new Error('tree stop failed')
      if (success) {
        vi.mocked(terminateWindowsYtDlpTree).mockImplementationOnce(() => {
          close()
          return Promise.resolve('sent')
        })
      } else {
        vi.mocked(terminateWindowsYtDlpTree).mockRejectedValueOnce(stopFailure)
      }
      const controller = new AbortController()
      const reason = new Error('cancel')
      const running = start(controller.signal)
      controller.abort(reason)
      await expect(running.result).rejects.toBe(reason)
      const cleanup = await running.cleanup
      if (success) {
        expect(cleanup).toEqual({ status: 'closed' })
      } else {
        expect(cleanup.status).toBe('unconfirmed')
        expect('cause' in cleanup && cleanup.cause).toBe(stopFailure)
      }
      expect(child.stdout.destroyed && child.stderr.destroyed).toBe(true)
      expect(terminateWindowsYtDlpTree).toHaveBeenCalledExactlyOnceWith(child, 2000)
      expect(signalRunningYtDlpGroup).not.toHaveBeenCalled()
    },
  )
})
