import { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import type { YoutubeApiRequestContext } from '#src/youtubeDataApi/mapYoutubeApiError'
import type { YoutubeApiStreamResponse } from '#src/youtubeDataApi/requestYoutubeApi'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { requestYoutubeApiSuite } from '#test/cases/unit/youtubeDataApi/requestYoutubeApi'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = requestYoutubeApiSuite.cases
const REQUEST_TIMEOUT_MS = 10_000

vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn() } }))

/**
 * Runtime return type of the API call. The SDK represents an HTTP 204 body as an empty string.
 *
 * @param options - Streaming and cancellation options supplied by the request wrapper.
 * @returns A promise resolving to the SDK response status and body.
 * @throws Rejects if the SDK call fails.
 */
type SdkCall = (
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

/**
 * Access the SDK client's videos object with the stream call signature used here.
 *
 * @param params - Method-specific parameters for the list request.
 * @param options - Streaming and cancellation options supplied by the request wrapper.
 * @returns A promise resolving to the SDK response status and body.
 * @throws Rejects if the SDK call fails.
 */
type StreamList = (
  params: youtube_v3.Params$Resource$Videos$List,
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

let callMock: Mock<SdkCall>
const bodies: Readable[] = []

/**
 * Widen only the body type to admit the SDK's runtime empty string for HTTP 204.
 *
 * @param requestSignal - Cancellation signal. Omit to use only the request timeout.
 * @param context - API request context. Defaults to API-key access.
 * @returns A promise resolving to the JSON response or a classified failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
const request = (
  requestSignal?: AbortSignal,
  context?: YoutubeApiRequestContext,
): ReturnType<typeof requestYoutubeApi> =>
  requestYoutubeApi(
    (options) => callMock(options) as Promise<YoutubeApiStreamResponse>,
    requestSignal,
    context,
  )

/**
 * Track created bodies for cleanup if the test fails early.
 *
 * @param body - Body stream to release during teardown.
 * @returns The same stream.
 */
const trackBody = (body: Readable): Readable => {
  bodies.push(body)
  return body
}

/**
 * Creates and tracks a readable response body from text.
 *
 * @param body - Response body text.
 * @param autoDestroy - Whether the stream destroys itself after completion. Defaults to true.
 * @returns A tracked byte stream.
 */
const createBody = (body: string, autoDestroy = true): Readable =>
  trackBody(Readable.from([Buffer.from(body)], { objectMode: false, autoDestroy }))

/**
 * Fail with the specified cause when reading the body starts.
 *
 * @param cause - Error used to destroy the stream.
 * @param onRead - Optional observer called before destroying the stream.
 * @returns A tracked readable stream that fails when consumed.
 */
const createFailingBody = (cause: Error, onRead?: () => void): Readable =>
  trackBody(
    new Readable({
      /**
       * Simulates an error while consuming the response body.
       *
       * @returns No value. The stream is destroyed with the arranged error.
       */
      read() {
        onRead?.()
        this.destroy(cause)
      },
    }),
  )

beforeEach(() => {
  // Prevent real API traffic even if setup is incomplete.
  callMock = vi.fn<SdkCall>().mockRejectedValue(new Error('No SDK response was arranged.'))
  vi.mocked(logger.debug).mockReset()
})

afterEach(() => {
  // Release the body with its original destroy implementation even when the test replaced it.
  vi.restoreAllMocks()
  for (const body of bodies) {
    body.destroy()
  }
  bodies.length = 0
})

describe('requestYoutubeApi', () => {
  it(caseTitle(cases.success), async () => {
    const responseBody = {
      items: [{ id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'Test video' } }],
    }
    callMock.mockResolvedValue({ status: 200, data: createBody(JSON.stringify(responseBody)) })
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(112.5)

    const result = await request()

    expect(result).toEqual({ ok: true, data: responseBody })
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'success', durationMs: 12.5 }],
    ])
    expect(callMock).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.callOptions), async () => {
    callMock.mockResolvedValue({ status: 200, data: createBody('{"items":[]}') })

    await request()

    // Combine deadline and cancellation into one signal and make one stream request with retries disabled.
    expect(callMock).toHaveBeenCalledExactlyOnceWith({
      signal: expect.any(AbortSignal) as unknown,
      retry: false,
      responseType: 'stream',
      validateStatus: expect.any(Function) as unknown,
    })
    // Receive unsuccessful HTTP statuses as ordinary responses.
    const options = callMock.mock.calls[0]?.[0]
    expect(options?.validateStatus?.(403)).toBe(true)
    expect(options?.validateStatus?.(304)).toBe(true)
  })

  it.each(
    caseRows(cases.httpFailure, {
      badRequest: { status: 400, name: 'YOUTUBE_HTTP_ERROR', code: 3003 },
      forbidden: { status: 403, name: 'YOUTUBE_PERMISSION_ERROR', code: 3009 },
      notFound: { status: 404, name: 'YOUTUBE_HTTP_ERROR', code: 3003 },
      tooManyRequests: { status: 429, name: 'YOUTUBE_RATE_LIMITED', code: 3011 },
      internalServerError: { status: 500, name: 'YOUTUBE_API_ERROR', code: 3010 },
      serviceUnavailable: { status: 503, name: 'YOUTUBE_API_ERROR', code: 3010 },
      notModified: { status: 304, name: 'YOUTUBE_HTTP_ERROR', code: 3003 },
    }),
  )('$name', async ({ data: { status, name, code } }) => {
    const body = createBody('<html>private-response-body</html>')
    callMock.mockResolvedValue({ status, data: body })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name, code })
    expect(error.params).toEqual({ httpStatus: status })
    expect(error).not.toHaveProperty('cause')
    expect(error.message).not.toContain('private-')
    expect(body.destroyed).toBe(true)
    expect(callMock).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.httpFailureWithoutBody), async () => {
    callMock.mockResolvedValue({ status: 503, data: createBody('') })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_API_ERROR', code: 3010 })
    expect(error.params).toEqual({ httpStatus: 503 })
    expect(error).not.toHaveProperty('cause')
    expect(callMock).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.httpFailureCancellationRejected), async () => {
    const cleanupError = new Error('private-cleanup-error')
    const body = createBody('{}', false)
    const destroySpy = vi.spyOn(body, 'destroy').mockImplementation(() => {
      throw cleanupError
    })
    callMock.mockResolvedValue({ status: 503, data: body })

    const result = await request()

    const error = expectFailureResult(result)
    expect(destroySpy).toHaveBeenCalledExactlyOnceWith()
    expect(error).toMatchObject({ name: 'YOUTUBE_API_ERROR', code: 3010 })
    expect(error.params).toEqual({ httpStatus: 503 })
    expect(error).not.toHaveProperty('cause')
    expect(error.message).not.toContain('private-cleanup-error')
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      [
        'youtube.request.completed',
        { outcome: 'failure', durationMs: expect.any(Number) as unknown },
      ],
    ])
  })

  it(caseTitle(cases.networkFailure), async () => {
    const cause = new TypeError('Network failure')
    callMock.mockRejectedValue(cause)

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_NETWORK_ERROR', code: 3002, params: {} })
    expect(error.cause).toBe(cause)
    expect(logger.debug).toHaveBeenLastCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  it(caseTitle(cases.invalidJson), async () => {
    callMock.mockResolvedValue({ status: 200, data: createBody('not JSON') })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
    expect(error.cause).toBeInstanceOf(SyntaxError)
  })

  it(caseTitle(cases.requestTimeout), async () => {
    const controller = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
    callMock.mockImplementation(
      (options) =>
        new Promise((_resolve, reject) => {
          const signal = options.signal
          if (!signal) {
            reject(new Error('No abort signal was provided'))
            return
          }
          signal.addEventListener('abort', () => reject(timeoutError), { once: true })
        }),
    )

    const pending = request()
    controller.abort(timeoutError)
    const result = await pending

    const error = expectFailureResult(result)
    expect(error).toMatchObject({
      name: 'YOUTUBE_TIMEOUT',
      code: 3001,
      params: { timeoutMs: REQUEST_TIMEOUT_MS },
    })
    expect(error.cause).toBe(timeoutError)
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(REQUEST_TIMEOUT_MS)
    expect(callMock.mock.calls[0]?.[0].signal).toBe(controller.signal)
  })

  it(caseTitle(cases.bodyDecodeFailure), async () => {
    const cause = new TypeError('Unable to read the body')
    callMock.mockResolvedValue({ status: 200, data: createFailingBody(cause) })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
    expect(error.cause).toBe(cause)
  })

  it(caseTitle(cases.bodyTimeout), async () => {
    const controller = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
    const bodyError = new DOMException('The operation was aborted.', 'AbortError')
    const body = createFailingBody(bodyError, () => controller.abort(timeoutError))
    callMock.mockResolvedValue({ status: 200, data: body })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({
      name: 'YOUTUBE_TIMEOUT',
      code: 3001,
      params: { timeoutMs: REQUEST_TIMEOUT_MS },
    })
    expect(error.cause).toBe(bodyError)
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(REQUEST_TIMEOUT_MS)
    expect(callMock.mock.calls[0]?.[0].signal).toBe(controller.signal)
  })

  it.each(
    caseRows(cases.rejectionReason, {
      error: { reason: new Error('Unexpected failure') },
      string: { reason: 'Unexpected failure' },
      null: { reason: null },
      undefined: { reason: undefined },
      number: { reason: 42 },
      boolean: { reason: false },
    }),
  )('$name', async ({ data: { reason } }) => {
    callMock.mockRejectedValue(reason)

    const result = await request()

    const error = expectFailureResult(result)
    expect(error.name).toBe('YOUTUBE_NETWORK_ERROR')
    expect(error.cause).toBe(reason)
  })
})

it(caseTitle(cases.privateJsonError), async () => {
  const cause = new SyntaxError('private-body is not valid JSON')
  const originalStack = cause.stack
  callMock.mockResolvedValue({ status: 200, data: createBody('private-body') })
  vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
    throw cause
  })

  const result = await request()

  const error = expectFailureResult(result)
  expect(error.message).not.toContain('private-body')
  expect(error.params).toEqual({})
  expect(error.cause).toBe(cause)
  expect(cause.message).toBe('private-body is not valid JSON')
  expect(cause.stack).toBe(originalStack)
  expect(error.stack).toContain('requestYoutubeApi')
})

describe('requestYoutubeApi boundaries', () => {
  it.each(
    caseRows(cases.unvalidatedJson, {
      null: null,
      boolean: false,
      number: 42,
      string: 'a JSON string',
      array: [] as const,
      object: { unexpected: 'field' },
    }),
  )('$name', async ({ data: body }) => {
    callMock.mockResolvedValue({ status: 200, data: createBody(JSON.stringify(body)) })

    expect(await request()).toEqual({
      ok: true,
      data: body,
    })
  })

  it.each(
    caseRows(cases.unabortedTimeout, {
      request: 'request',
      body: 'body',
    }),
  )('$name', async ({ data: stage }) => {
    const controller = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
    const cause = new DOMException('External timeout', 'TimeoutError')
    if (stage === 'request') {
      callMock.mockRejectedValue(cause)
    } else {
      callMock.mockResolvedValue({ status: 200, data: createFailingBody(cause) })
    }

    const result = await request()

    const error = expectFailureResult(result)
    expect(controller.signal.aborted).toBe(false)
    expect(error.name).toBe(stage === 'request' ? 'YOUTUBE_NETWORK_ERROR' : 'YOUTUBE_BODY_ERROR')
    expect(error.cause).toBe(cause)
  })

  it.each(
    caseRows(cases.channelLoginHttp, {
      authReason: { status: 400, reasons: ['keyInvalid'], code: 3229 },
      permissionReason: { status: 400, reasons: ['forbidden'], code: 3229 },
      unauthorized: { status: 401, reasons: [], code: 3229 },
      forbidden: { status: 403, reasons: [], code: 3229 },
      quota: { status: 403, reasons: ['forbidden', 'quotaExceeded'], code: 3007 },
      rate: { status: 403, reasons: ['forbidden', 'rateLimitExceeded'], code: 3011 },
      tooManyRequests: { status: 429, reasons: [], code: 3011 },
      server: { status: 503, reasons: ['forbidden', 'quotaExceeded'], code: 3010 },
    }),
  )('$name', async ({ data: { status, reasons, code } }) => {
    const body = createBody(
      JSON.stringify({
        error: { message: 'private-provider-body', errors: reasons.map((reason) => ({ reason })) },
      }),
    )
    callMock.mockResolvedValue({ status, data: body })

    const error = expectFailureResult(await request(undefined, 'channel-login'))
    expect(error.code).toBe(code)
    expect(error.params).toEqual({ httpStatus: status })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(error.message).not.toContain('private-')
    expect(body.destroyed).toBe(true)
  })

  it.each(
    caseRows(cases.channelLoginPrivateCause, {
      network: {
        code: 3002,
        /**
         * Arranges an SDK request rejection.
         *
         * @param cause - Error used as the rejection reason.
         * @returns The configured SDK mock.
         */
        arrange: (cause: Error) => callMock.mockRejectedValue(cause),
      },
      invalidJson: {
        code: 3004,
        /**
         * Arranges a successful response containing invalid JSON.
         *
         * @param cause - Error whose message supplies the malformed body.
         * @returns The configured SDK mock.
         */
        arrange: (cause: Error) =>
          callMock.mockResolvedValue({ status: 200, data: createBody(cause.message) }),
      },
      bodyStream: {
        code: 3004,
        /**
         * Arranges a successful response with a failing stream.
         *
         * @param cause - Error emitted while reading the body.
         * @returns The configured SDK mock.
         */
        arrange: (cause: Error) =>
          callMock.mockResolvedValue({ status: 200, data: createFailingBody(cause) }),
      },
      unexpected: {
        code: 9001,
        /**
         * Arranges an exception when constructing the timeout signal.
         *
         * @param cause - Error thrown by the timeout factory.
         * @returns The configured timeout spy.
         */
        arrange: (cause: Error) =>
          vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
            throw cause
          }),
      },
    }),
  )('$name', async ({ data: { arrange, code } }) => {
    arrange(new Error('private-oauth-diagnostic'))

    const error = expectFailureResult(await request(undefined, 'channel-login'))
    expect(error.code).toBe(code)
    expect(error.params).toEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(error.message).not.toContain('private-')
    expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-')
  })

  it.each(caseRows(cases.channelLoginTimeout, { request: 'request', body: 'body' } as const))(
    '$name',
    async ({ data: stage }) => {
      const deadline = new AbortController()
      vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      const cause = new DOMException('private-oauth-deadline', 'TimeoutError')
      if (stage === 'request') {
        callMock.mockImplementation(() => {
          deadline.abort(cause)
          return Promise.reject(cause)
        })
      } else {
        callMock.mockResolvedValue({
          status: 200,
          data: createFailingBody(cause, () => deadline.abort(cause)),
        })
      }

      const error = expectFailureResult(await request(undefined, 'channel-login'))
      expect(error.code).toBe(3001)
      expect(error.params).toEqual({ timeoutMs: REQUEST_TIMEOUT_MS })
      expect(Object.hasOwn(error, 'cause')).toBe(false)
      expect(error.message).not.toContain('private-')
      expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-')
    },
  )

  it(caseTitle(cases.channelLoginCancelled), async () => {
    const caller = new AbortController()
    const reason = new Error('private-caller-interruption')
    callMock.mockImplementation(() => {
      caller.abort(reason)
      return Promise.reject(new Error('private-sdk-error'))
    })

    await expect(request(caller.signal, 'channel-login')).rejects.toBe(reason)
    expect(logger.debug).toHaveBeenLastCalledWith('youtube.request.completed', {
      outcome: 'cancelled',
      durationMs: expect.any(Number) as unknown,
    })
    expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-')
  })

  it.each(
    caseRows(cases.playlistHttp, {
      nextPage: {
        context: { method: 'playlists.list', authMethod: 'oauth', hasPageToken: true },
        status: 400,
        reason: 'invalidPageToken',
        code: 2008,
        params: {},
      },
      firstPage: {
        context: { method: 'playlists.list', authMethod: 'oauth', hasPageToken: false },
        status: 400,
        reason: 'invalidPageToken',
        code: 3003,
        params: { httpStatus: 400 },
      },
      playlistItems: {
        context: { method: 'playlistItems.list', authMethod: 'oauth', hasPageToken: false },
        status: 404,
        reason: 'playlistNotFound',
        code: 3206,
        params: { httpStatus: 404, reason: 'not-found' },
      },
      myPlaylists: {
        context: { method: 'playlists.list', authMethod: 'oauth', hasPageToken: false },
        status: 404,
        reason: 'playlistNotFound',
        code: 3003,
        params: { httpStatus: 404 },
      },
      apiKeyInvalid: {
        context: { method: 'playlistItems.list', authMethod: 'api-key', hasPageToken: false },
        status: 400,
        reason: 'keyInvalid',
        code: 3008,
        params: { httpStatus: 400 },
      },
      oauthKeyReason: {
        context: { method: 'playlistItems.list', authMethod: 'oauth', hasPageToken: false },
        status: 400,
        reason: 'keyInvalid',
        code: 3003,
        params: { httpStatus: 400 },
      },
      apiKeyPlaylistUnavailable: {
        context: { method: 'playlistItems.list', authMethod: 'api-key', hasPageToken: false },
        status: 403,
        reason: 'playlistItemsNotAccessible',
        code: 3206,
        params: { httpStatus: 403, reason: 'access-denied' },
      },
      apiKeyNextPage: {
        context: { method: 'playlistItems.list', authMethod: 'api-key', hasPageToken: true },
        status: 400,
        reason: 'invalidPageToken',
        code: 2008,
        params: {},
      },
    } as const),
  )('$name', async ({ data: { context, status, reason, code, params } }) => {
    const body = createBody(
      JSON.stringify({ error: { message: 'private-playlist-response', errors: [{ reason }] } }),
    )
    callMock.mockResolvedValue({ status, data: body })

    const error = expectFailureResult(await request(undefined, context))
    expect(error.code).toBe(code)
    expect(error.params).toEqual(params)
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(error.message).not.toContain('private-')
    expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-')
    expect(body.destroyed).toBe(true)
    expect(callMock).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.playlistPrivateCause, {
      network: {
        context: { method: 'playlists.list', authMethod: 'oauth', hasPageToken: false },
        stage: 'request',
        code: 3002,
      },
      bodyStream: {
        context: { method: 'playlistItems.list', authMethod: 'oauth', hasPageToken: false },
        stage: 'body',
        code: 3004,
      },
      apiKeyNetwork: {
        context: { method: 'playlistItems.list', authMethod: 'api-key', hasPageToken: false },
        stage: 'request',
        code: 3002,
      },
      apiKeyBodyStream: {
        context: { method: 'playlistItems.list', authMethod: 'api-key', hasPageToken: false },
        stage: 'body',
        code: 3004,
      },
    } as const),
  )('$name', async ({ data: { context, stage, code } }) => {
    const cause = new Error('private-playlist-diagnostic')
    if (stage === 'request') {
      callMock.mockRejectedValue(cause)
    } else {
      callMock.mockResolvedValue({ status: 200, data: createFailingBody(cause) })
    }

    const error = expectFailureResult(await request(undefined, context))
    expect(error.code).toBe(code)
    expect(error.params).toEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(error.message).not.toContain('private-')
    expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-')
    expect(callMock).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.setupException), async () => {
    const cause = new Error('Failed to create timeout signal')
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      throw cause
    })
    vi.spyOn(performance, 'now').mockReturnValueOnce(200).mockReturnValueOnce(207)

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'UNEXPECTED_ERROR', code: 9001, params: {} })
    expect(error.cause).toBe(cause)
    expect(callMock).not.toHaveBeenCalled()
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'failure', durationMs: 7 }],
    ])
  })

  it(caseTitle(cases.privateCommunicationLogs), async () => {
    const privateClient = createYoutubeClient('private-api-key')
    const privateVideos: { list: StreamList } = privateClient.videos
    const cause = new Error('private-external-message')
    vi.spyOn(privateVideos, 'list').mockRejectedValue(cause)
    vi.spyOn(performance, 'now').mockReturnValueOnce(300).mockReturnValueOnce(305.5)

    // Call the method on an API-key-configured client through call as in production.
    await requestYoutubeApi((options) =>
      privateClient.videos.list({ id: [YTF.VIDEO_ID.DEFAULT], part: ['snippet'] }, options),
    )

    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'failure', durationMs: 5.5 }],
    ])
  })

  it.each(
    caseRows(cases.httpReasonClassification, {
      quota: {
        status: 403,
        body: { error: { errors: [{ reason: 'quotaExceeded', message: 'private-response' }] } },
        name: 'YOUTUBE_QUOTA_EXCEEDED',
        code: 3007,
      },
      authentication: {
        status: 400,
        body: {
          error: {
            details: [
              {
                '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
                domain: 'googleapis.com',
                reason: 'API_KEY_INVALID',
              },
            ],
            message: 'private-response',
          },
        },
        name: 'YOUTUBE_AUTH_ERROR',
        code: 3008,
      },
    }),
  )('$name', async ({ data: { status, body, name, code } }) => {
    callMock.mockResolvedValue({ status, data: createBody(JSON.stringify(body)) })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name, code })
    expect(error.params).toEqual({ httpStatus: status })
    expect(error).not.toHaveProperty('cause')
    expect(JSON.stringify(error)).not.toContain('private-response')
    expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-response')
    expect(callMock).toHaveBeenCalledTimes(1)
  })

  it.each(caseRows(cases.httpBodyFailure, { interrupted: false, timeout: true }))(
    '$name',
    async ({ data: timesOut }) => {
      const controller = new AbortController()
      const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
      const bodyError = new Error('private-body-failure')
      const body = trackBody(
        Readable.from(
          (function* () {
            // Fall back to the status if body reading fails before completion even after receiving part of a reason.
            yield Buffer.from('{"error":{"errors":[{"reason":"quotaExceeded"}]}')
            if (timesOut) {
              controller.abort(new DOMException('Request timed out', 'TimeoutError'))
            }
            throw bodyError
          })(),
          { objectMode: false },
        ),
      )
      callMock.mockResolvedValue({ status: 403, data: body })

      const result = await request()

      const error = expectFailureResult(result)
      expect(error).toMatchObject({ name: 'YOUTUBE_PERMISSION_ERROR', code: 3009 })
      expect(error.params).toEqual({ httpStatus: 403 })
      expect(error).not.toHaveProperty('cause')
      expect(body.destroyed).toBe(true)
      expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(REQUEST_TIMEOUT_MS)
      expect(callMock).toHaveBeenCalledTimes(1)
    },
  )

  it(caseTitle(cases.noContent), async () => {
    callMock.mockResolvedValue({ status: 204, data: '' })

    const result = await request()

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
    expect(error.cause).toBeInstanceOf(SyntaxError)
  })

  it.each(
    caseRows(cases.noContentPrivateCause, {
      channelLogin: 'channel-login',
      oauthPlaylist: { method: 'playlists.list', authMethod: 'oauth', hasPageToken: false },
      apiKeyPlaylist: { method: 'playlistItems.list', authMethod: 'api-key', hasPageToken: false },
    } as const),
  )('$name', async ({ data: context }) => {
    callMock.mockResolvedValue({ status: 204, data: '' })

    const error = expectFailureResult(await request(undefined, context))

    expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
    expect(error).not.toHaveProperty('cause')
    expect(callMock).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.bodyCleanup, { success: '{}', invalidJson: 'invalid JSON' }))(
    '$name',
    async ({ data: content }) => {
      const body = createBody(content, false)
      const destroySpy = vi.spyOn(body, 'destroy')
      callMock.mockResolvedValue({ status: 200, data: body })
      vi.mocked(logger.debug).mockImplementation((event) => {
        if (event === 'youtube.request.completed') {
          expect(body.destroyed).toBe(true)
        }
      })

      const result = await request()

      expect(result.ok).toBe(content === '{}')
      expect(destroySpy).toHaveBeenCalledExactlyOnceWith()
      expect(body.destroyed).toBe(true)
    },
  )

  it(caseTitle(cases.alreadyDestroyedBody), async () => {
    const body = createBody('{}')
    const destroySpy = vi.spyOn(body, 'destroy')
    callMock.mockResolvedValue({ status: 200, data: body })

    const result = await request()

    expect(result).toEqual({ ok: true, data: {} })
    expect(body.destroyed).toBe(true)
    // Avoid a second destroy in finally for an already destroyed body.
    expect(destroySpy).toHaveBeenCalledTimes(1)
  })

  it.each(caseRows(cases.cleanupFailure, { success: '{}', invalidJson: 'invalid JSON' }))(
    '$name',
    async ({ data: content }) => {
      const body = createBody(content, false)
      const cleanupError = new Error('private-cleanup-error')
      const parseError = new SyntaxError('private-parse-error')
      const destroySpy = vi.spyOn(body, 'destroy').mockImplementation(() => {
        throw cleanupError
      })
      callMock.mockResolvedValue({ status: 200, data: body })
      if (content !== '{}') {
        vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
          throw parseError
        })
      }

      const result = await request()

      expect(destroySpy).toHaveBeenCalledExactlyOnceWith()
      if (content === '{}') {
        expect(result).toEqual({ ok: true, data: {} })
      } else {
        const error = expectFailureResult(result)
        expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004 })
        expect(error.cause).toBe(parseError)
      }
      expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-')
    },
  )
})
