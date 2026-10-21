import { logger, shutdownLogging } from '../../../src/logging/index.ts'
import { AppError } from '../../../src/result/index.ts'

const cause = Object.assign(new Error('private vendor denial'), { code: 'VENDOR_DENIED' })
const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 }, cause })
logger.warn('tool.completed', { outcome: 'failure', error })
await shutdownLogging()
