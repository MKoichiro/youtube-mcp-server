#!/usr/bin/env node
// ビルド後 index.js にそのまま転写される． npx -y package-name で実行可能にするための shebang 行

import { parseCliArgs } from './cli/parseCliArgs.ts'
import { logger } from './logging/index.ts'
import { createProcessShutdown } from './runtime/processShutdown.ts'

/** 起動引数を検証し，サーバーの起動または端末の認証操作を実行する． */
const main = async (): Promise<void> => {
  const argv = process.argv.slice(2)
  const command = parseCliArgs(argv)
  if (command === null && argv[0] !== 'auth') {
    const shutdown = createProcessShutdown({
      beginCleanup: () => [],
      reportError: () => {},
      // 引数や parser の例外文をそのまま出さず，固定の利用案内を記録する．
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
