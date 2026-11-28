import { ChildProcess, spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, Readable } from 'node:stream'

import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { observeYtDlpProcess, YtDlpOutputLimitError } from '#src/ytDlp/process/observeYtDlpProcess'
import { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { observeYtDlpProcessSuite } from '#test/cases/unit/ytDlp/process/observeYtDlpProcess'

const cases = observeYtDlpProcessSuite.cases
const zeroLimits = { stdoutBytes: 0, stderrBytes: 0 }

/**
 * Create a handle with test-controlled close and error events without launching an OS process.
 *
 * @param stdout - Readable standard output. Defaults to an empty stream.
 * @param stderr - Readable standard error. Defaults to an empty stream.
 * @returns An event-emitting child with the supplied streams attached.
 */
const createChild = (stdout = Readable.from([]), stderr = Readable.from([])) => {
  const stdio: ReturnType<typeof startYtDlpProcess>['stdio'] = [
    null,
    stdout,
    stderr,
    undefined,
    undefined,
  ]
  return Object.assign(new ChildProcess(), { stdin: null, stdout, stderr, stdio })
}

describe('observeYtDlpProcess', () => {
  it(caseTitle(cases.split), async () => {
    const bytes = Buffer.from('字')
    const child = createChild(
      Readable.from([bytes.subarray(0, 1), bytes.subarray(1)]),
      Readable.from([Buffer.from('warn')]),
    )
    const observed = observeYtDlpProcess(child, { stdoutBytes: 3, stderrBytes: 4 })
    child.emit('close', 7, null)
    await expect(observed.result).resolves.toEqual({
      exitCode: 7,
      exitSignal: null,
      stdout: '字',
      stderr: 'warn',
    })
  })

  it(caseTitle(cases.signal), async () => {
    const child = createChild()
    const observed = observeYtDlpProcess(child, zeroLimits)
    child.emit('close', null, 'SIGTERM')
    await expect(observed.result).resolves.toEqual({
      exitCode: null,
      exitSignal: 'SIGTERM',
      stdout: '',
      stderr: '',
    })
  })

  it.each(caseRows(cases.earlyFailure, { stdout: 'stdout', stderr: 'stderr' } as const))(
    '$name',
    async ({ data: name }) => {
      // Limit only the selected stream to three bytes of a four-byte character.
      const output = Readable.from([Buffer.from('🌙')])
      const child = name === 'stdout' ? createChild(output) : createChild(Readable.from([]), output)
      const observed = observeYtDlpProcess(child, {
        stdoutBytes: name === 'stdout' ? 3 : 8,
        stderrBytes: name === 'stderr' ? 3 : 8,
      })
      const closed = vi.fn()
      void observed.closed.then(closed)
      await expect(observed.result).rejects.toBeInstanceOf(YtDlpOutputLimitError)
      await expect(observed.result).rejects.toBeInstanceOf(RangeError)
      await expect(observed.result).rejects.toMatchObject({
        name: 'YtDlpOutputLimitError',
        message: `yt-dlp ${name} exceeded 3 bytes`,
        stream: name,
        limitBytes: 3,
      })
      expect(closed).not.toHaveBeenCalled()
      child.emit('close', 1, null)
      await expect(observed.closed).resolves.toEqual({
        exitCode: 1,
        exitSignal: null,
        processError: undefined,
      })
    },
  )

  it(caseTitle(cases.readError), async () => {
    const stderr = new PassThrough()
    const child = createChild(Readable.from([]), stderr)
    const observed = observeYtDlpProcess(child, zeroLimits)
    const failure = new RangeError('yt-dlp stderr exceeded 0 bytes')
    stderr.destroy(failure)
    await expect(observed.result).rejects.toBe(failure)
    child.emit('close', 0, null)
    await expect(observed.closed).resolves.toEqual({
      exitCode: 0,
      exitSignal: null,
      processError: undefined,
    })
  })

  it.each(
    caseRows(cases.invalid, {
      negative: ['stdout', -1],
      fraction: ['stderr', 0.5],
      unsafe: ['stdout', Number.MAX_SAFE_INTEGER + 1],
    } as const),
  )('$name', async ({ data: [name, limit] }) => {
    const child = createChild()
    const limits = { ...zeroLimits, [`${name}Bytes`]: limit }
    const observed = observeYtDlpProcess(child, limits)
    child.emit('close', 0, null)
    await expect(observed.result).rejects.toBeInstanceOf(RangeError)
    await expect(observed.result).rejects.not.toBeInstanceOf(YtDlpOutputLimitError)
    await expect(observed.result).rejects.toThrow(`Invalid byte limit for yt-dlp ${name}`)
  })

  it(caseTitle(cases.processError), async () => {
    const child = createChild()
    const observed = observeYtDlpProcess(child, zeroLimits)
    const first = new Error('first child error')
    child.emit('error', first)
    child.emit('error', new Error('later child error'))
    child.emit('close', 1, null)
    await expect(observed.result).rejects.toBe(first)
    expect((await observed.closed).processError).toBe(first)
  })

  it(caseTitle(cases.output), async () => {
    const size = 2 * 1024 * 1024
    const child = spawn(
      process.execPath,
      [
        '-e',
        `
      process.stderr.write(Buffer.alloc(${size}, 120), () => {
        process.stdout.write('done')
        process.exitCode = 7
      })
    `,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    const observed = observeYtDlpProcess(child, { stdoutBytes: 4, stderrBytes: size })
    // Reap the child at test completion even if failing to read one stream would otherwise hang.
    onTestFinished(async () => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL')
      }
      await observed.closed
    })
    const result = await observed.result
    expect(result.exitCode).toBe(7)
    expect(result.exitSignal).toBeNull()
    expect(result.stdout).toBe('done')
    expect(result.stderr === 'x'.repeat(size)).toBe(true)
  })

  it(caseTitle(cases.missing), async () => {
    const directory = await mkdtemp(join(tmpdir(), 'yt-dlp-observe-'))
    try {
      const observed = observeYtDlpProcess(
        startYtDlpProcess(join(directory, 'missing'), []),
        zeroLimits,
      )
      // Observe result rejection immediately after startup failure and compare it with close.
      const failed = expect(observed.result).rejects.toMatchObject({ code: 'ENOENT' })
      const status = await observed.closed
      await failed
      expect(status.processError).toMatchObject({ code: 'ENOENT' })
      await expect(observed.result).rejects.toBe(status.processError)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
