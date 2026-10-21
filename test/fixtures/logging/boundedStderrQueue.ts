import { logger, shutdownLogging } from '../../../src/logging/index.ts'

for (let index = 0; index < 2000; index += 1) logger.info('日'.repeat(1000) + index)
setImmediate(() => process.stdout.write('responsive\n'))
await shutdownLogging()
