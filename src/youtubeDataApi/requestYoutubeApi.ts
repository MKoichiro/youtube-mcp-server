import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { mapYoutubeApiError, type YoutubeApiRequestContext } from './mapYoutubeApiError.ts'
import {
  sendYoutubeApiRequest,
  YOUTUBE_API_TIMEOUT_MS,
  type YoutubeApiCall,
} from './sendYoutubeApiRequest.ts'

export type { YoutubeApiCall, YoutubeApiStreamResponse } from './sendYoutubeApiRequest.ts'

/**
 * Calls a YouTube API method once and reads the successful response body as JSON.
 *
 * @remarks
 * A single ten-second timeout covers transport and body consumption. The SDK accepts all HTTP
 * statuses without retrying. Non-success responses are classified by status and, when available, the
 * error body.
 * Only the default API-key context retains transport exceptions as causes. Method-specific requests
 * (including search.list) and channel login omit them. Client cancellation takes precedence over
 * timeout and HTTP failures.
 * The body is cleaned up before completion. Debug logs record duration and outcome without request
 * URLs, bodies, credentials, causes, or abort reasons.
 *
 * @param call - Calls the selected API method with the supplied options and previously prepared
 * method arguments.
 *
 * @param requestSignal - Optional client cancellation signal. When omitted only the timeout applies.
 * @param context - API-key access by default, channel-login for OAuth verification, or the API
 * method, authentication method and token presence for a listing or search.
 * @returns A promise resolving to the unvalidated JSON value on success or a classified application
 * failure.
 * @throws Rejects with the request signal's reason on cancellation.
 */
export const requestYoutubeApi = async (
  call: YoutubeApiCall,
  requestSignal?: AbortSignal,
  context: YoutubeApiRequestContext = 'api-key',
): Promise<Result<unknown>> => {
  const startedAt = performance.now()
  logger.debug('youtube.request.started')

  /**
   * Controls whether a transport exception is included in an application error.
   *
   * @param cause - Exception raised by the SDK or response reader.
   * @returns Error options with the cause for the default API-key context, or an empty object for
   * method-specific and channel-login requests.
   */
  const causeOptions = (cause: unknown): ErrorOptions => (context === 'api-key' ? { cause } : {})

  /**
   * Logs the elapsed time and result if the request is still active.
   *
   * @param result - Successful or failed retrieval result.
   * @returns The original result.
   * @throws The request's reason if it has been cancelled.
   */
  const complete = (result: Result<unknown>): Result<unknown> => {
    requestSignal?.throwIfAborted()

    logger.debug('youtube.request.completed', {
      outcome: result.ok ? 'success' : 'failure',
      durationMs: performance.now() - startedAt,
    })
    return result
  }

  try {
    const response = await sendYoutubeApiRequest(call, requestSignal)

    if (response.kind !== 'requestError' && (response.status < 200 || response.status >= 300)) {
      // An unreadable error body still leaves the HTTP status available for classification.
      const body = response.kind === 'response' ? response.body : undefined
      return complete({ ok: false, error: mapYoutubeApiError(response.status, body, context) })
    }
    if (response.kind === 'response') {
      return complete(success(response.body))
    }

    if (response.kind === 'noContent') {
      const cause = new SyntaxError('Expected a JSON response body but received HTTP 204.')
      return complete(failure(EN.YOUTUBE_BODY_ERROR, causeOptions(cause)))
    }

    const options = causeOptions(response.cause)
    if (response.timedOut) {
      return complete(
        failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: YOUTUBE_API_TIMEOUT_MS }, ...options }),
      )
    }
    const name = response.kind === 'requestError' ? EN.YOUTUBE_NETWORK_ERROR : EN.YOUTUBE_BODY_ERROR
    return complete(failure(name, options))
  } catch (cause) {
    if (requestSignal?.aborted) {
      // Exclude client-controlled cancellation reasons from logs.
      logger.debug('youtube.request.completed', {
        outcome: 'cancelled',
        durationMs: performance.now() - startedAt,
      })

      // Propagate the request's abort reason rather than an SDK exception.
      requestSignal.throwIfAborted()
    }

    return complete(failure(EN.UNEXPECTED_ERROR, causeOptions(cause)))
  }
}
