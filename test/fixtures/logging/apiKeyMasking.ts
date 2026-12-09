import { AppError } from '#src/errors/index'
import { logger, shutdownLogging } from '#src/logging/index'

const secret = process.argv[2]
if (secret === undefined) {
  throw new Error('Expected an API key for the masking scenario.')
}
// Select the variable so that each configured API key runs through the same scenario.
const variableName = process.argv[3] ?? 'YOUTUBE_API_KEY'
process.env[variableName] = '  ' + secret + '  '
const cause = Object.assign(new Error('private ' + secret), { code: secret })
const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 }, cause })
// Include the secret in both message and stack to verify that log output masks it.
error.message = 'Failed with ' + secret + '.'
Error.captureStackTrace(error)
const originalMessage = error.message
logger.error('request.failed', {
  error,
  message: 'Failed with {credential}.',
  params: { credential: secret, nested: { key: secret } },
})
await shutdownLogging()
if (error.message !== originalMessage || cause.code !== secret) {
  throw new Error('Error mutated')
}
