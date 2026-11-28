import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { writeAuthTerminal } from '#src/cli/authTerminal'
import { runAuthCli } from '#src/cli/runAuthCli'
import { runAuthCommand } from '#src/cli/runAuthCommand'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { abortLogging, shutdownLogging } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runAuthCliSuite } from '#test/cases/unit/cli/runAuthCli'

vi.mock('#src/cli/authTerminal', () => ({ writeAuthTerminal: vi.fn() }))
vi.mock('#src/cli/runAuthCommand', () => ({ runAuthCommand: vi.fn() }))
vi.mock('#src/logging/index', () => ({ abortLogging: vi.fn(), shutdownLogging: vi.fn() }))

const cases = runAuthCliSuite.cases
/**
 * Snapshots the current interrupt and termination signal listeners.
 *
 * @returns The listener arrays for SIGINT and SIGTERM.
 */
const signalListeners = () => ({
  SIGINT: process.listeners('SIGINT'),
  SIGTERM: process.listeners('SIGTERM'),
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(shutdownLogging).mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('runAuthCli', () => {
  it(caseTitle(cases.consent), async () => {
    const problem = failure(EN.AUTH_CHANNEL_UNCONFIRMED)
    vi.mocked(runAuthCommand).mockResolvedValue(problem)

    expect(await runAuthCli({ kind: 'login' })).toBe(1)
    expect(writeAuthTerminal).toHaveBeenCalledExactlyOnceWith(
      `Google consent succeeded. ${problem.error.message} [3205]\n`,
    )
  })

  it(caseTitle(cases.unexpected), async () => {
    const before = signalListeners()
    vi.mocked(runAuthCommand).mockRejectedValue(new Error('private exception text'))

    expect(await runAuthCli({ kind: 'login' })).toBe(1)
    expect(writeAuthTerminal).toHaveBeenCalledExactlyOnceWith(
      'An unexpected error occurred while processing the request. [9001]\n',
    )
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(signalListeners()).toStrictEqual(before)
  })

  it(caseTitle(cases.outputFailure), async () => {
    vi.mocked(runAuthCommand).mockResolvedValue(success('Logout completed.'))
    vi.mocked(writeAuthTerminal).mockImplementationOnce(() => {
      throw new Error('terminal unavailable')
    })

    expect(await runAuthCli({ kind: 'logout' })).toBe(1)
    expect(writeAuthTerminal).toHaveBeenCalledExactlyOnceWith('Logout completed.\n')
    expect(shutdownLogging).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.interrupted, {
      login: { kind: 'login', first: 'SIGINT', result: failure(EN.AUTH_LOGIN_ABORTED), code: 130 },
      use: {
        kind: 'use',
        first: 'SIGTERM',
        result: failure(EN.AUTH_CHANNEL_SELECTION_ABORTED),
        code: 143,
      },
      logout: {
        kind: 'logout',
        first: 'SIGINT',
        result: failure(EN.AUTH_LOGOUT_ABORTED),
        code: 130,
      },
      saved: { kind: 'logout', first: 'SIGINT', result: success('Logout completed.'), code: 0 },
      failed: {
        kind: 'logout',
        first: 'SIGTERM',
        result: failure(EN.AUTH_STORE_UNAVAILABLE),
        code: 1,
      },
    } as const),
  )('$name', async ({ data }) => {
    const before = signalListeners()
    const aborted = vi.fn()
    vi.mocked(runAuthCommand).mockImplementationOnce((_command, signal) => {
      signal.addEventListener('abort', aborted, { once: true })
      const second = data.first === 'SIGINT' ? 'SIGTERM' : 'SIGINT'
      // Invoke only listeners installed by this CLI and leave the test runner's process signals alone.
      for (const name of [data.first, second] as const) {
        const listeners = process
          .listeners(name)
          .filter((listener) => !before[name].includes(listener))
        expect(listeners).toHaveLength(1)
        listeners[0]!(name)
      }
      return Promise.resolve(data.result)
    })

    expect(await runAuthCli({ kind: data.kind })).toBe(data.code)
    expect(aborted).toHaveBeenCalledOnce()
    const result = data.result
    const message = result.ok ? result.data : `${result.error.message} [${result.error.code}]`
    expect(writeAuthTerminal).toHaveBeenCalledExactlyOnceWith(`${message}\n`)
    expect(signalListeners()).toStrictEqual(before)
  })

  it(caseTitle(cases.loggingDeadline), async () => {
    vi.useFakeTimers()
    const before = signalListeners()
    vi.mocked(runAuthCommand).mockImplementationOnce(() => {
      vi.advanceTimersByTime(2_000)
      expect(abortLogging).not.toHaveBeenCalled()
      return Promise.resolve(success('Logout completed.'))
    })
    let started!: () => void
    const draining = new Promise<void>((resolve) => {
      started = resolve
    })
    vi.mocked(shutdownLogging).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          vi.mocked(abortLogging).mockImplementationOnce(resolve)
          started()
        }),
    )

    const completion = runAuthCli({ kind: 'logout' })
    await draining
    const during = signalListeners()
    expect(during.SIGINT).toHaveLength(before.SIGINT.length + 1)
    expect(during.SIGTERM).toHaveLength(before.SIGTERM.length + 1)
    vi.advanceTimersByTime(999)
    expect(abortLogging).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(await completion).toBe(0)
    expect(abortLogging).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    expect(signalListeners()).toStrictEqual(before)
  })
})
