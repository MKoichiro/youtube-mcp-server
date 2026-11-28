import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { abortLogging, shutdownLogging } from '#src/logging/index'
import { EXIT_CODES } from '#src/runtime/processShutdown'

import { writeAuthTerminal } from './authTerminal.ts'
import type { CliCommand } from './parseCliArgs.ts'

const LOG_DRAIN_TIMEOUT_MS = 1_000

const interruptedErrorByCommand = {
  login: EN.AUTH_LOGIN_ABORTED,
  use: EN.AUTH_CHANNEL_SELECTION_ABORTED,
  logout: EN.AUTH_LOGOUT_ABORTED,
} as const

/**
 * Suppress terminal write failures so diagnostics cannot expose the original text.
 *
 * @param message - Text to print with a trailing newline.
 * @param exitCode - Status to return when the write succeeds.
 * @returns The supplied status, or one if writing fails.
 */
const report = (message: string, exitCode: number): number => {
  try {
    writeAuthTerminal(`${message}\n`)
    return exitCode
  } catch {
    return 1
  }
}

/**
 * Forwards process cancellation to the authentication command and prints its final result.
 *
 * @param command - Parsed authentication action, or null when the arguments following auth are invalid.
 * @returns Zero on success, one on failure, or the exit code of the first signal that interrupted the command.
 */
export const runAuthCli = async (
  command: Exclude<CliCommand, { kind: 'server' }> | null,
): Promise<number> => {
  if (command === null) {
    return report(
      'Usage:\n  youtube-mcp-server auth login [--client-file <path>]\n' +
        '  youtube-mcp-server auth use\n  youtube-mcp-server auth logout',
      1,
    )
  }

  const controller = new AbortController()
  let interruptedExitCode = 1
  /**
   * Cancels the current operation using the first received process signal.
   *
   * @param signal - Interrupt or termination signal received by the process.
   * @returns No value.
   */
  const onSignal = (signal: 'SIGINT' | 'SIGTERM'): void => {
    if (!controller.signal.aborted) {
      interruptedExitCode = EXIT_CODES[signal]
      controller.abort()
    }
  }
  process.on('SIGINT', onSignal)
  process.on('SIGTERM', onSignal)

  try {
    const { runAuthCommand } = await import('./runAuthCommand.ts')
    const result = await runAuthCommand(command, controller.signal)
    if (result.ok) {
      return report(result.data, 0)
    }

    const { error } = result
    const consent =
      command.kind === 'login' && error.name === EN.AUTH_CHANNEL_UNCONFIRMED
        ? 'Google consent succeeded. '
        : ''
    const exitCode =
      error.name === interruptedErrorByCommand[command.kind] ? interruptedExitCode : 1
    return report(`${consent}${error.message} [${error.code}]`, exitCode)
  } catch {
    const error = new AppError(EN.UNEXPECTED_ERROR)
    return report(`${error.message} [${error.code}]`, 1)
  } finally {
    // Bound the wait for diagnostic logs accepted during channel verification.
    const deadline = setTimeout(abortLogging, LOG_DRAIN_TIMEOUT_MS)
    try {
      await shutdownLogging()
    } finally {
      clearTimeout(deadline)
      process.off('SIGINT', onSignal)
      process.off('SIGTERM', onSignal)
    }
  }
}
