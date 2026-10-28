import { parseArgs } from 'node:util'

import { abortLogging, logger, shutdownLogging } from './logging/index.ts'
import { runHttpServer } from './runHttpServer.ts'
import { runStdioServer } from './runStdioServer.ts'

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
    const exitCode = Number(process.exitCode) || 1
    process.exitCode = exitCode

    setTimeout(() => {
      abortLogging()
      process.exit(exitCode)
    }, 1_000).unref()

    // 引数や parser の例外文をそのまま出さず，固定の利用案内を記録する．
    logger.error('server.startup_failed', {
      reason: 'invalid_arguments',
      exitCode,
      message: 'Invalid startup arguments. Use --transport stdio or --transport http.',
    })
    await shutdownLogging()
    return
  }

  // runner の障害を，引数不正として捕捉しない．
  if (transport === 'stdio') {
    runStdioServer()
    return
  }
  runHttpServer()
}

await main()
