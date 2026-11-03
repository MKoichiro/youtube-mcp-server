#!/usr/bin/env node
// ビルド後 index.js にそのまま転写される． npx -y package-name で実行可能にするための shebang 行

import { parseArgs } from 'node:util'

import { logger } from './logging/index.ts'
import { createProcessShutdown } from './runtime/processShutdown.ts'
import { runApplication } from './runtime/runApplication.ts'

/** 起動引数を検証し，選択された接続方式のサーバーを起動する． */
const main = async (): Promise<void> => {
  let transport: 'stdio' | 'http'

  try {
    const { values } = parseArgs({
      options: {
        transport: { type: 'string', default: 'stdio' },
      },
      strict: true,
      allowPositionals: false,
    })

    // parseArgs は文字列型までを検査するため，許可する値はここで検査する．
    if (values.transport !== 'stdio' && values.transport !== 'http') {
      throw new Error('Unsupported transport.')
    }
    transport = values.transport
  } catch {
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

  // runner の障害を，引数不正として捕捉しない．
  runApplication(transport)
}

await main()
