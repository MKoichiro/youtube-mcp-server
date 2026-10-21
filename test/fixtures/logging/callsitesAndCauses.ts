import { logger, shutdownLogging } from '../../../src/logging/index.ts'
import { AppError } from '../../../src/result/index.ts'

function normalOrigin() {
  logger.info('normal.completed', { message: 'Processed {count} items.', params: { count: 3 } })
}
function causeOrigin() {
  return Object.assign(new TypeError('private vendor message'), { code: 'VENDOR_CONNECT_17' })
}
function errorOrigin() {
  return new AppError('YOUTUBE_NETWORK_ERROR', { cause: causeOrigin() })
}
function loggingOrigin(error: AppError) {
  logger.error('request.failed', {
    error,
    message: 'Request {requestId} failed.',
    params: { requestId: 7 },
  })
}
normalOrigin()
loggingOrigin(errorOrigin())
await shutdownLogging()
