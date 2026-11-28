import { AppError } from '#src/errors/index'
import { logger, shutdownLogging } from '#src/logging/index'

/**
 * Emit an ordinary log record from a named call site.
 *
 * @returns No value.
 */
function normalOrigin() {
  logger.info('normal.completed', { message: 'Processed {count} items.', params: { count: 3 } })
}
/**
 * Create an external cause with a distinct stack origin.
 *
 * @returns A TypeError carrying the fixture's vendor code.
 */
function causeOrigin() {
  return Object.assign(new TypeError('private vendor message'), { code: 'VENDOR_CONNECT_17' })
}
/**
 * Create an application error from the external cause.
 *
 * @returns The wrapped network error.
 */
function errorOrigin() {
  return new AppError('YOUTUBE_NETWORK_ERROR', { cause: causeOrigin() })
}
/**
 * Log an application failure from a separate call site.
 *
 * @param error - Application error whose creation stack is examined.
 * @returns No value.
 */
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
