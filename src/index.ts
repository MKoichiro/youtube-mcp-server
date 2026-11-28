#!/usr/bin/env node
// The build preserves this shebang so npx can invoke the installed executable.

import { parseCliArgs } from './cli/parseCliArgs.ts'
import { logger } from './logging/index.ts'
import { createProcessShutdown } from './runtime/processShutdown.ts'

/**
 * Validates startup arguments and starts the server or runs a terminal authentication command.
 *
 * @returns Resolves after dispatching server startup, completing authentication, or shutting down for invalid arguments.
 */
const main = async (): Promise<void> => {
  const argv = process.argv.slice(2)
  const command = parseCliArgs(argv)
  if (command === null && argv[0] !== 'auth') {
    const shutdown = createProcessShutdown({
      beginCleanup: () => [],
      reportError: () => {},
      // Log fixed usage guidance to avoid exposing input or parser exceptions.
      onStopping: (reason, exitCode) => {
        logger.error('server.startup_failed', {
          reason,
          exitCode,
          message: 'Invalid startup arguments. Use --transport stdio or --transport http.',
        })
      },
    })
    await shutdown.stop('INVALID_ARGUMENTS')
    return
  }

  if (command?.kind === 'server') {
    const { runApplication } = await import('./runtime/runApplication.ts')
    runApplication(command.transport)
    return
  }

  const { runAuthCli } = await import('./cli/runAuthCli.ts')
  const exitCode = await runAuthCli(command)
  process.exitCode = Number(process.exitCode) || exitCode
}

await main()
