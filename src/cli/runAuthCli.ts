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

/** 端末への書き込みが失敗した場合も，例外や出力しようとした内容を外に出さず終了する． */
const report = (message: string, exitCode: number): number => {
  try {
    writeAuthTerminal(`${message}\n`)
    return exitCode
  } catch {
    return 1
  }
}

/**
 * 認証コマンドにプロセスの中断を伝え，処理が確定した後で結果を端末に表示する．
 *
 * @param command - 引数解析で選ばれた認証操作．auth に続く引数が不正な場合は null．
 * @returns 成功は 0，通常の失敗は 1．シグナルで操作を中断した場合は最初のシグナルの終了コード．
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
    // チャンネル照合で受け付けた診断ログの終了だけに期限を設ける．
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
