import { logger, shutdownLogging } from '#src/logging/index'

logger.info('before')
await shutdownLogging()
process.stderr.write('stderr remains open\n')
