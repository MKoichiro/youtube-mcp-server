import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'

import type { StreamMethodOptions } from '@googleapis/youtube'

/** Deadline in milliseconds for one SDK request, including the response body. */
export const YOUTUBE_API_TIMEOUT_MS = 10_000

/** HTTP status and body stream supplied by a YouTube SDK method. */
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
 * @returns A promise resolving to the SDK response, including its HTTP status.
 * @throws Rejects if the SDK request cannot obtain a response.
 */
export type YoutubeApiCall = (options: StreamMethodOptions) => Promise<YoutubeApiStreamResponse>

/** Observations from one SDK call, before applying read or write error rules. */
export type YoutubeApiTransportResult =
  | { readonly kind: 'response'; readonly status: number; readonly body: unknown }
  | { readonly kind: 'noContent'; readonly status: 204 }
  | { readonly kind: 'requestError'; readonly cause: unknown; readonly timedOut: boolean }
  | {
      readonly kind: 'bodyError'
      readonly status: number
      readonly cause: unknown
      readonly timedOut: boolean
    }

/**
 * Calls a prepared YouTube SDK method once and reads JSON when the response has a body.
 *
 * @param call - Calls the selected SDK method with its prepared arguments and the stream options.
 * @param requestSignal - Cancels the operation. If omitted, only the request deadline applies.
 * @returns A promise resolving to a no-content result for HTTP 204 or the status and parsed JSON.
 * If the call fails, a request error means the SDK supplied no response. A body error includes
 * the received status when the body could not be read or parsed.
 * Error causes are internal and may contain credentials or response data.
 * @throws The caller's abort reason on cancellation, or an exception from setting up the deadline.
 */
export const sendYoutubeApiRequest = async (
  call: YoutubeApiCall,
  requestSignal?: AbortSignal,
): Promise<YoutubeApiTransportResult> => {
  requestSignal?.throwIfAborted()
  const timeoutSignal = AbortSignal.timeout(YOUTUBE_API_TIMEOUT_MS)
  const signal =
    requestSignal === undefined ? timeoutSignal : AbortSignal.any([requestSignal, timeoutSignal])

  let response: YoutubeApiStreamResponse
  try {
    response = await call({
      signal,
      retry: false,
      responseType: 'stream',
      /**
       * Keeps the response available for classification at every HTTP status.
       *
       * @returns True for every status.
       */
      validateStatus: () => true,
    })
  } catch (cause) {
    requestSignal?.throwIfAborted()
    return { kind: 'requestError', cause, timedOut: timeoutSignal.aborted }
  }

  let result: YoutubeApiTransportResult
  try {
    signal.throwIfAborted()
    if (response.status === 204) {
      result = { kind: 'noContent', status: 204 }
    } else {
      const responseText = await text(response.data)
      signal.throwIfAborted()
      const body: unknown = JSON.parse(responseText)
      result = { kind: 'response', status: response.status, body }
    }
  } catch (cause) {
    result = { kind: 'bodyError', status: response.status, cause, timedOut: timeoutSignal.aborted }
  } finally {
    try {
      if (response.data instanceof Readable && !response.data.destroyed) {
        response.data.destroy()
      }
    } catch {
      // A cleanup failure must preserve the original outcome.
    }
  }

  // Cancellation during cleanup takes precedence over the transport result.
  requestSignal?.throwIfAborted()
  return result
}
