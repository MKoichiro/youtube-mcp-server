import { logger, withLogContext, shutdownLogging } from '../../../src/logging/index.ts'

logger.debug('hidden')
await withLogContext('get-video-info', async () => {
  await Promise.resolve()
  logger.info('tool.completed', { outcome: 'success', durationMs: 12 })
})
logger.info('server.stopping', { reason: 'connection_closed', exitCode: 0 })
await shutdownLogging()
logger.info('late')
