import { logger, shutdownLogging } from '../../../src/logging/index.ts'
import { AppError } from '../../../src/result/index.ts'

process.env.LOG_LEVEL = 'debug'
const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 } })
logger.debug('debug.record')
logger.info('info.record', { error })
logger.warn('warn.record', { error: new AppError('UNEXPECTED_ERROR') })
logger.error('error.record')
await shutdownLogging()
