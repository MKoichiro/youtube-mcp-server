import { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideoResponseBody } from '#src/youtubeDataApi/fetchVideoResponseBody'
import type { VideosRequest } from '#src/youtubeDataApi/videos/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchVideoResponseBodySuite } from '#test/cases/unit/youtubeDataApi/fetchVideoResponseBody'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchVideoResponseBodySuite.cases
const videosRequest: VideosRequest = {
  videoIds: [YTF.VIDEO_ID.DEFAULT],
  includeDescription: true,
  includeTags: false,
}
const REQUEST_TIMEOUT_MS = 10_000

vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn() } }))

// 実クライアントの同じ videos オブジェクトを，今回使う stream 呼び出しの型で参照する．
// callback overload と未使用の応答メタデータは，この単体試験の対象に含めない．
type StreamList = (
  params: youtube_v3.Params$Resource$Videos$List,
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

let youtubeClient: youtube_v3.Youtube
let listSpy: MockInstance<StreamList>
const bodies: Readable[] = []

/** 試験途中に失敗した場合も，作成した本文を後始末できるよう保持する． */
const trackBody = (body: Readable): Readable => {
  bodies.push(body)
  return body
}

const createBody = (body: string, autoDestroy = true): Readable =>
  trackBody(Readable.from([Buffer.from(body)], { objectMode: false, autoDestroy }))

/** 本文の読み取りが開始された時点で，指定された原因によって失敗する． */
const createFailingBody = (cause: Error, onRead?: () => void): Readable =>
  trackBody(
    new Readable({
      read() {
        onRead?.()
        this.destroy(cause)
      },
    }),
  )

beforeEach(() => {
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  const videos: { list: StreamList } = youtubeClient.videos
  listSpy = vi.spyOn(videos, 'list')
  // 準備漏れがあっても実 API へ通信しない．
  listSpy.mockRejectedValue(new Error('No SDK response was arranged.'))
  vi.mocked(logger.debug).mockReset()
})

afterEach(() => {
  // destroy 自体を差し替えた試験でも，元の実装で本文を解放する．
  vi.restoreAllMocks()
  for (const body of bodies) {
    body.destroy()
  }
  bodies.length = 0
})

describe('fetchVideoResponseBody', () => {
  it(caseTitle(cases.success), async () => {
    const responseBody = {
      items: [{ id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'Test video' } }],
    }
    listSpy.mockResolvedValue({ status: 200, data: createBody(JSON.stringify(responseBody)) })
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(112.5)

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    expect(result).toEqual({ ok: true, data: responseBody })
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'success', durationMs: 12.5 }],
    ])
    expect(listSpy).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.requestParameters), async () => {
    listSpy.mockResolvedValue({ status: 200, data: createBody('{"items":[]}') })
    const requestedIds = Object.freeze([YTF.VIDEO_ID.DEFAULT, 'abcdefghijk'])

    // 読み取り専用の複数 ID を，一回の SDK 呼び出しへ渡す．
    await fetchVideoResponseBody({ ...videosRequest, videoIds: requestedIds }, youtubeClient)

    expect(listSpy).toHaveBeenCalledExactlyOnceWith(
      { id: requestedIds, part: ['snippet', 'contentDetails'] },
      {
        signal: expect.any(AbortSignal) as unknown,
        retry: false,
        responseType: 'stream',
        validateStatus: expect.any(Function) as unknown,
      },
    )
    // SDK へは元配列を共有せずコピーを渡し，呼び出し元の ID 一覧を保護する．
    expect(listSpy.mock.calls[0]?.[0].id).not.toBe(requestedIds)
    expect(requestedIds).toEqual([YTF.VIDEO_ID.DEFAULT, 'abcdefghijk'])
    const options = listSpy.mock.calls[0]?.[1]
    expect(options?.validateStatus?.(403)).toBe(true)
    expect(options?.validateStatus?.(304)).toBe(true)
  })

  it(caseTitle(cases.emptyVideoIds), async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout')

    // ID フィルターのない要求を送らず，通信開始前に内部の呼び出し不備として扱う．
    const result = await fetchVideoResponseBody({ ...videosRequest, videoIds: [] }, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'UNEXPECTED_ERROR', code: 9001 })
    expect(error.cause).toBeInstanceOf(RangeError)
    expect(listSpy).not.toHaveBeenCalled()
    expect(timeoutSpy).not.toHaveBeenCalled()
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      [
        'youtube.request.completed',
        { outcome: 'failure', durationMs: expect.any(Number) as unknown },
      ],
    ])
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
    listSpy.mockResolvedValue({ status, data: body })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name, code })
    expect(error.params).toEqual({ httpStatus: status })
    expect(error).not.toHaveProperty('cause')
    expect(error.message).not.toContain('private-')
    expect(body.destroyed).toBe(true)
    expect(listSpy).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.httpFailureWithoutBody), async () => {
    listSpy.mockResolvedValue({ status: 503, data: createBody('') })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_API_ERROR', code: 3010 })
    expect(error.params).toEqual({ httpStatus: 503 })
    expect(error).not.toHaveProperty('cause')
    expect(listSpy).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.httpFailureCancellationRejected), async () => {
    const cleanupError = new Error('private-cleanup-error')
    const body = createBody('{}', false)
    const destroySpy = vi.spyOn(body, 'destroy').mockImplementation(() => {
      throw cleanupError
    })
    listSpy.mockResolvedValue({ status: 503, data: body })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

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
    listSpy.mockRejectedValue(cause)

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_NETWORK_ERROR', code: 3002, params: {} })
    expect(error.cause).toBe(cause)
    expect(logger.debug).toHaveBeenLastCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  it(caseTitle(cases.invalidJson), async () => {
    listSpy.mockResolvedValue({ status: 200, data: createBody('not JSON') })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
    expect(error.cause).toBeInstanceOf(SyntaxError)
  })

  it(caseTitle(cases.requestTimeout), async () => {
    const controller = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
    listSpy.mockImplementation(
      (_params, options) =>
        new Promise((_resolve, reject) => {
          const signal = options.signal
          if (!signal) {
            reject(new Error('No abort signal was provided'))
            return
          }
          signal.addEventListener('abort', () => reject(timeoutError), { once: true })
        }),
    )

    const pending = fetchVideoResponseBody(videosRequest, youtubeClient)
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
    expect(listSpy.mock.calls[0]?.[1].signal).toBe(controller.signal)
  })

  it(caseTitle(cases.bodyDecodeFailure), async () => {
    const cause = new TypeError('Unable to read the body')
    listSpy.mockResolvedValue({ status: 200, data: createFailingBody(cause) })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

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
    listSpy.mockResolvedValue({ status: 200, data: body })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({
      name: 'YOUTUBE_TIMEOUT',
      code: 3001,
      params: { timeoutMs: REQUEST_TIMEOUT_MS },
    })
    expect(error.cause).toBe(bodyError)
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(REQUEST_TIMEOUT_MS)
    expect(listSpy.mock.calls[0]?.[1].signal).toBe(controller.signal)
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
    listSpy.mockRejectedValue(reason)

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error.name).toBe('YOUTUBE_NETWORK_ERROR')
    expect(error.cause).toBe(reason)
  })
})

it(caseTitle(cases.privateJsonError), async () => {
  const cause = new SyntaxError('private-body is not valid JSON')
  const originalStack = cause.stack
  listSpy.mockResolvedValue({ status: 200, data: createBody('private-body') })
  vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
    throw cause
  })

  const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

  const error = expectFailureResult(result)
  expect(error.message).not.toContain('private-body')
  expect(error.params).toEqual({})
  expect(error.cause).toBe(cause)
  expect(cause.message).toBe('private-body is not valid JSON')
  expect(cause.stack).toBe(originalStack)
  expect(error.stack).toContain('fetchVideoResponseBody')
})

describe('fetchVideoResponseBody boundaries', () => {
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
    listSpy.mockResolvedValue({ status: 200, data: createBody(JSON.stringify(body)) })

    expect(await fetchVideoResponseBody(videosRequest, youtubeClient)).toEqual({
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
      listSpy.mockRejectedValue(cause)
    } else {
      listSpy.mockResolvedValue({ status: 200, data: createFailingBody(cause) })
    }

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(controller.signal.aborted).toBe(false)
    expect(error.name).toBe(stage === 'request' ? 'YOUTUBE_NETWORK_ERROR' : 'YOUTUBE_BODY_ERROR')
    expect(error.cause).toBe(cause)
  })

  it(caseTitle(cases.setupException), async () => {
    const cause = new Error('Failed to create timeout signal')
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      throw cause
    })
    vi.spyOn(performance, 'now').mockReturnValueOnce(200).mockReturnValueOnce(207)

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'UNEXPECTED_ERROR', code: 9001, params: {} })
    expect(error.cause).toBe(cause)
    expect(listSpy).not.toHaveBeenCalled()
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

    await fetchVideoResponseBody(videosRequest, privateClient)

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
    listSpy.mockResolvedValue({ status, data: createBody(JSON.stringify(body)) })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name, code })
    expect(error.params).toEqual({ httpStatus: status })
    expect(error).not.toHaveProperty('cause')
    expect(JSON.stringify(error)).not.toContain('private-response')
    expect(JSON.stringify(vi.mocked(logger.debug).mock.calls)).not.toContain('private-response')
    expect(listSpy).toHaveBeenCalledTimes(1)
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
            // reason を含む途中の本文が届いても，読み取り完了前の失敗なら status に戻る．
            yield Buffer.from('{"error":{"errors":[{"reason":"quotaExceeded"}]}')
            if (timesOut) {
              controller.abort(new DOMException('Request timed out', 'TimeoutError'))
            }
            throw bodyError
          })(),
          { objectMode: false },
        ),
      )
      listSpy.mockResolvedValue({ status: 403, data: body })

      const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

      const error = expectFailureResult(result)
      expect(error).toMatchObject({ name: 'YOUTUBE_PERMISSION_ERROR', code: 3009 })
      expect(error.params).toEqual({ httpStatus: 403 })
      expect(error).not.toHaveProperty('cause')
      expect(body.destroyed).toBe(true)
      expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(REQUEST_TIMEOUT_MS)
      expect(listSpy).toHaveBeenCalledTimes(1)
    },
  )

  it(caseTitle(cases.noContent), async () => {
    listSpy.mockResolvedValue({ status: 204, data: '' })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    const error = expectFailureResult(result)
    expect(error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
    expect(error.cause).toBeInstanceOf(SyntaxError)
  })

  it.each(caseRows(cases.bodyCleanup, { success: '{}', invalidJson: 'invalid JSON' }))(
    '$name',
    async ({ data: content }) => {
      const body = createBody(content, false)
      const destroySpy = vi.spyOn(body, 'destroy')
      listSpy.mockResolvedValue({ status: 200, data: body })
      vi.mocked(logger.debug).mockImplementation((event) => {
        if (event === 'youtube.request.completed') {
          expect(body.destroyed).toBe(true)
        }
      })

      const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

      expect(result.ok).toBe(content === '{}')
      expect(destroySpy).toHaveBeenCalledExactlyOnceWith()
      expect(body.destroyed).toBe(true)
    },
  )

  it(caseTitle(cases.alreadyDestroyedBody), async () => {
    const body = createBody('{}')
    const destroySpy = vi.spyOn(body, 'destroy')
    listSpy.mockResolvedValue({ status: 200, data: body })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    expect(result).toEqual({ ok: true, data: {} })
    expect(body.destroyed).toBe(true)
    // 自動破棄済みの本文に，finally から二度目の destroy を行わない．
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
      listSpy.mockResolvedValue({ status: 200, data: body })
      if (content !== '{}') {
        vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
          throw parseError
        })
      }

      const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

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
