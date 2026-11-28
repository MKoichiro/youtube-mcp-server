import { ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { signalRunningYtDlpGroup } from '#src/ytDlp/process/signalRunningYtDlpGroup'
import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { signalRunningYtDlpGroupSuite } from '#test/cases/unit/ytDlp/process/signalRunningYtDlpGroup'

type Child = ReturnType<typeof startYtDlpProcess>
const cases = signalRunningYtDlpGroupSuite.cases
const originalPlatform = process.platform

afterEach(() => {
  vi.restoreAllMocks()
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

/**
 * Prevent mock handles from sending real signals.
 *
 * @param platform - Platform exposed to the code under test. Defaults to Linux.
 * @returns The process.kill spy that records signal attempts.
 */
const mockSignal = (platform: NodeJS.Platform = 'linux') => {
  Object.defineProperty(process, 'platform', { value: platform })
  return vi.spyOn(process, 'kill').mockReturnValue(true)
}

/**
 * Construct a child with the supplied process state.
 *
 * @param pid - Child PID, or undefined if spawning failed.
 * @param exitCode - Exit code. Defaults to null while running.
 * @param signalCode - Terminating signal. Defaults to null while running.
 * @returns A child handle exposing this state and empty output streams.
 */
const handle = (
  pid: number | undefined,
  exitCode: number | null = null,
  signalCode: NodeJS.Signals | null = null,
): Child => {
  const stdout = Readable.from([])
  const stderr = Readable.from([])
  const stdio: Child['stdio'] = [null, stdout, stderr, undefined, undefined]
  const child = Object.assign(new ChildProcess(), {
    stdin: null,
    stdout,
    stderr,
    stdio,
    exitCode,
    signalCode,
  })
  Object.defineProperty(child, 'pid', { value: pid })
  return child
}

/**
 * During live tests, send signals only to the still-running group started by this test.
 *
 * @param leader - Group leader started by this test.
 * @param signal - Signal permitted for this invocation.
 * @returns The signal delivery status returned by signalRunningYtDlpGroup.
 * @throws If the fixture is no longer live, the target is outside its group or delivery fails unexpectedly.
 */
const sendToFixture = (leader: Child, signal: 'SIGTERM' | 'SIGKILL') => {
  const pid = leader.pid
  if (
    pid === undefined ||
    !Number.isSafeInteger(pid) ||
    pid <= 1 ||
    leader.exitCode !== null ||
    leader.signalCode !== null
  ) {
    throw new Error('Expected a live test group leader')
  }
  const send = process.kill.bind(process)
  const guard = vi.spyOn(process, 'kill').mockImplementation((target, requested) => {
    if (target !== -pid || requested !== signal) {
      throw new Error('Refused signal outside the test group')
    }
    return send(target, requested)
  })
  try {
    return signalRunningYtDlpGroup(leader, signal)
  } finally {
    guard.mockRestore()
  }
}

/**
 * Start a detached process group for the test.
 *
 * @param source - JavaScript executed by the group leader.
 * @param args - Arguments forwarded to the script.
 * @returns The spawned leader with piped output streams.
 */
const startLeader = (source: string, ...args: string[]) =>
  spawn(process.execPath, ['-e', source, ...args], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

/**
 * Observe output, readiness and exit from the fixture.
 *
 * @param child - Child process with readable standard output.
 * @returns Collected lines, a readiness promise that rejects on early exit or an unexpected first line, and the close promise.
 */
const watch = (child: ChildProcess & { stdout: Readable }) => {
  const closed = once(child, 'close')
  const lines: string[] = []
  const output = createInterface({ input: child.stdout })
  output.on('line', (line) => lines.push(line))
  const ready = Promise.race([
    once(output, 'line').then(([line]) => {
      expect(line).toBe('ready')
    }),
    closed.then(() => {
      throw new Error('Fixture closed before reporting readiness')
    }),
  ])
  return { lines, ready, closed }
}

describe('signalRunningYtDlpGroup', () => {
  it.each(caseRows(cases.send, { term: 'SIGTERM', kill: 'SIGKILL' } as const))(
    '$name',
    ({ data: signal }) => {
      const kill = mockSignal()
      expect(signalRunningYtDlpGroup(handle(512), signal)).toBe('sent')
      expect(kill).toHaveBeenCalledExactlyOnceWith(-512, signal)
    },
  )

  it(caseTitle(cases.noPid), () => {
    const kill = mockSignal()
    expect(signalRunningYtDlpGroup(handle(undefined), 'SIGTERM')).toBe('absent')
    expect(kill).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalid, {
      zero: 0,
      one: 1,
      negative: -3,
      fraction: 1.5,
      unsafe: Number.MAX_SAFE_INTEGER + 1,
    }),
  )('$name', ({ data: pid }) => {
    const kill = mockSignal()
    expect(() => signalRunningYtDlpGroup(handle(pid), 'SIGKILL')).toThrow(RangeError)
    expect(kill).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.exited, { code: [0, null], signal: [null, 'SIGTERM'] } as const))(
    '$name',
    ({ data: [code, signal] }) => {
      const kill = mockSignal()
      expect(signalRunningYtDlpGroup(handle(512, code, signal), 'SIGKILL')).toBe('leader-exited')
      expect(kill).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.disappeared), () => {
    mockSignal().mockImplementation(() => {
      throw Object.assign(new Error('missing group'), { code: 'ESRCH' })
    })
    expect(signalRunningYtDlpGroup(handle(512), 'SIGTERM')).toBe('absent')
  })

  it(caseTitle(cases.denied), async () => {
    const error = Object.assign(new Error('permission denied'), { code: 'EPERM' })
    mockSignal().mockImplementation(() => {
      throw error
    })
    await expect(
      Promise.resolve().then(() => signalRunningYtDlpGroup(handle(512), 'SIGTERM')),
    ).rejects.toBe(error)
  })

  it(caseTitle(cases.windows), () => {
    const kill = mockSignal('win32')
    expect(() => signalRunningYtDlpGroup(handle(512), 'SIGTERM')).toThrow(/Windows/)
    expect(kill).not.toHaveBeenCalled()
  })

  it.skipIf(originalPlatform === 'win32')(
    caseTitle(cases.realGroup),
    async () => {
      // Write ready to shared stdout only after parent and child have installed TERM handlers.
      const memberSource = `
      const { writeSync } = require('node:fs')
      const deadline = setTimeout(() => process.exit(81), 4000)
      process.on('SIGTERM', () => {
        writeSync(1, 'member TERM\\n')
        clearTimeout(deadline)
      })
      writeSync(1, 'ready\\n')
    `
      const leader = startLeader(
        `
      const { spawn } = require('node:child_process')
      const { writeSync } = require('node:fs')
      let notified = false
      let reaped = false
      const deadline = setTimeout(() => { process.exitCode = 82 }, 5500)
      process.on('SIGTERM', () => {
        notified = true
        writeSync(1, 'leader TERM\\n')
        if (reaped) clearTimeout(deadline)
      })
      const member = spawn(process.execPath, ['-e', process.argv[1]], { stdio: 'inherit' })
      member.once('close', (code) => {
        reaped = true
        process.exitCode = code ?? 83
        if (notified) clearTimeout(deadline)
      })
    `,
        memberSource,
      )
      const control = spawn(
        process.execPath,
        [
          '-e',
          `
      const { writeSync } = require('node:fs')
      const deadline = setTimeout(() => process.exit(84), 6000)
      process.on('SIGTERM', () => process.exit(85))
      process.stdin.once('data', () => {
        writeSync(1, 'alive\\n')
        clearTimeout(deadline)
        process.stdin.destroy()
      })
      writeSync(1, 'ready\\n')
    `,
        ],
        { detached: true, stdio: ['pipe', 'pipe', 'pipe'] },
      )
      const group = watch(leader)
      const separate = watch(control)
      try {
        await Promise.all([group.ready, separate.ready])
        expect(sendToFixture(leader, 'SIGTERM')).toBe('sent')
        await expect(group.closed).resolves.toEqual([0, null])
        expect(group.lines.sort()).toEqual(['leader TERM', 'member TERM', 'ready'])
        control.stdin.end('ping')
        await expect(separate.closed).resolves.toEqual([0, null])
        expect(separate.lines).toEqual(['ready', 'alive'])
      } finally {
        if (!control.stdin.writableEnded && !control.stdin.destroyed) {
          control.stdin.end('done')
        }
        await Promise.allSettled([group.closed, separate.closed])
      }
    },
    12000,
  )

  it.skipIf(originalPlatform === 'win32')(
    caseTitle(cases.realKill),
    async () => {
      const leader = startLeader(`
      setTimeout(() => process.exit(86), 4000)
      process.stdout.write('ready\\n')
    `)
      const group = watch(leader)
      try {
        await group.ready
        expect(sendToFixture(leader, 'SIGKILL')).toBe('sent')
        await expect(group.closed).resolves.toEqual([null, 'SIGKILL'])
      } finally {
        await group.closed
      }
    },
    8000,
  )
})
