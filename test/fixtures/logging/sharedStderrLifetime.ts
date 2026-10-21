import { logger, shutdownLogging } from '../../../src/logging/index.ts'

logger.info('before')
await shutdownLogging()
process.stderr.write('stderr remains open\n')
