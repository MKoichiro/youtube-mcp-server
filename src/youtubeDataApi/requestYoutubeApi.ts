import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'

import type { StreamMethodOptions } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { mapYoutubeApiError, type YoutubeApiRequestContext } from './mapYoutubeApiError.ts'

/** Timeout in milliseconds shared by the request and response-body read. */
const REQUEST_TIMEOUT_MS = 10_000

/** Status and body used by requestYoutubeApi from a streaming SDK response. */
export type YoutubeApiStreamResponse = {
  /** HTTP status, including non-2xx responses. */
  readonly status: number
  /** Response body stream. The SDK supplies an empty string at runtime for HTTP 204. */
  readonly data: Readable
}

/**
 * Calls a YouTube API method once with the common stream options.
 *
 * @param options - Options to forward unchanged to the selected SDK method.
 * @returns A promise resolving to the HTTP status and response body stream.
 * @throws Rejects if the SDK request cannot obtain a response.
 */
export type YoutubeApiCall = (options: StreamMethodOptions) => Promise<YoutubeApiStreamResponse>

/**
 * Calls a YouTube API method once and reads the successful response body as JSON.
 *
 * @remarks
 * A single ten-second timeout covers transport and body consumption. The SDK accepts all HTTP
 * statuses without retrying. Non-success responses are classified by status and, when available, the
 * error body.
 * Only the default API-key context retains transport exceptions as causes. Playlist listings and
 * channel-login requests omit them. Client cancellation takes precedence over timeout and HTTP failures.
 * The body is cleaned up before completion. Debug logs record duration and outcome without request
 * URLs, bodies, credentials, causes, or abort reasons.
 *
 * @param call - Calls the selected API method with the supplied options and previously prepared
 * method arguments.
 *
 * @param requestSignal - Optional client cancellation signal. When omitted only the timeout applies.
 * @param context - API-key access by default, channel-login for OAuth verification, or playlist
 * method, authentication method, and token presence for a listing.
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
   * playlist listings and channel-login requests.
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
    // Avoid sending an HTTP request after cancellation.
    requestSignal?.throwIfAborted()

    const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    // Share a single deadline across transport and body consumption.
    const signal =
      requestSignal === undefined ? timeoutSignal : AbortSignal.any([requestSignal, timeoutSignal])

    let response: YoutubeApiStreamResponse
    // Make one attempt and receive non-successful statuses as responses.
    try {
      response = await call({
        signal,
        retry: false,
        responseType: 'stream',
        /**
         * Allows the request handler to classify all HTTP statuses.
         *
         * @returns True for every response.
         */
        validateStatus: () => true,
      })
    } catch (cause) {
      // The completion check gives concurrent request cancellation priority.
      return complete(
        timeoutSignal.aborted
          ? failure(EN.YOUTUBE_TIMEOUT, {
              params: { timeoutMs: REQUEST_TIMEOUT_MS },
              ...causeOptions(cause),
            })
          : failure(EN.YOUTUBE_NETWORK_ERROR, causeOptions(cause)),
      )
    }

    // Read the response stream according to the HTTP status.
    let result: Result<unknown>
    try {
      // The finally block cleans up the body even if this check throws.
      requestSignal?.throwIfAborted()

      if (response.status >= 200 && response.status < 300) {
        try {
          // HTTP 204 supplies an empty string at runtime.
          const responseText = response.status === 204 ? '' : await text(response.data)
          requestSignal?.throwIfAborted()

          const data: unknown = JSON.parse(responseText)
          result = success(data)
        } catch (cause) {
          requestSignal?.throwIfAborted()
          result = timeoutSignal.aborted
            ? failure(EN.YOUTUBE_TIMEOUT, {
                params: { timeoutMs: REQUEST_TIMEOUT_MS },
                ...causeOptions(cause),
              })
            : failure(EN.YOUTUBE_BODY_ERROR, causeOptions(cause))
        }
      } else {
        let data: unknown
        try {
          const responseText = await text(response.data)
          requestSignal?.throwIfAborted()
          data = JSON.parse(responseText)
        } catch {
          // The error body supplies additional classification details.
          // Leave data undefined after a read failure, parse failure, or timeout.
          requestSignal?.throwIfAborted()
        }

        // The outer handler catches mapper exceptions. A failed body read is not attached as the cause.
        result = { ok: false, error: mapYoutubeApiError(response.status, data, context) }
      }
    } finally {
      try {
        // Destroy only actual streams that are still open.
        if (response.data instanceof Readable && !response.data.destroyed) {
          response.data.destroy()
        }
      } catch {
        // Preserve the retrieval result even when cleanup fails.
      }
    }

    // Check cancellation and log completion after body cleanup.
    return complete(result)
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
