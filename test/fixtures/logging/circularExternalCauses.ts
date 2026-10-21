import { logger, shutdownLogging } from '../../../src/logging/index.ts'
import { AppError } from '../../../src/result/index.ts'

const cause = Object.assign(new Error('private external message'), {
  code: 'VENDOR_FAILED',
  body: 'private response body',
})
cause.cause = cause
for (const name of ['UNEXPECTED_ERROR', 'YOUTUBE_BODY_ERROR'] as const) {
  logger.error('request.failed', { error: new AppError(name, { cause }) })
}
await shutdownLogging()
