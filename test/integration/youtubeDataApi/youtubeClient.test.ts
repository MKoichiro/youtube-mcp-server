import { once } from 'node:events'
import type { RequestListener, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import { afterEach, describe, expect, it } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { youtubeClientSuite } from '#test/cases/integration/youtubeDataApi/youtubeClient'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = youtubeClientSuite.cases
const REQUEST_TIMEOUT_MS = 10_000
// Bound a hung deadline test independently of API performance.
const DEADLINE_TEST_TIMEOUT_MS = REQUEST_TIMEOUT_MS * 2
const apiKey = YTF.API_KEY.DUMMY + '+&=/日本語'
const videoParams = {
  id: [YTF.VIDEO_ID.DEFAULT],
  part: ['snippet', 'contentDetails'],
}
const requestOptions = {
  retry: false,
  responseType: 'stream',
  validateStatus: () => true,
} as const
const responseBody = { items: [{ id: YTF.VIDEO_ID.DEFAULT, snippet: { title: '日本語の動画' } }] }
const responseText = JSON.stringify(responseBody)
const fixtures: YoutubeHttpServer[] = []
const pendingOperations: Promise<unknown>[] = []

/**
 * Handle rejections during cleanup. Each test checks its outcome with await or expect.
 *
 * @typeParam T - Success value of the operation under test.
 * @param pending - Outstanding SDK operation observed during cleanup.
 * @returns The original promise, preserving its value or rejection for the test.
 * @throws The returned promise preserves the original rejection.
 */
const observe = <T>(pending: Promise<T>): Promise<T> => {
  pendingOperations.push(pending)
  // Handle early failures while waiting for later synchronization.
  void pending.catch(() => {})
  return pending
}

/**
 * Redirect the SDK's default HTTP transport to the test server.
 *
 * @param handler - HTTP listener that builds the SDK response for this scenario.
 * @returns The listening fixture and YouTube SDK client configured to use it.
 * @throws Rejects if the loopback server cannot start.
 */
const startFixture = async (
  handler: RequestListener,
): Promise<{ server: YoutubeHttpServer; client: youtube_v3.Youtube }> => {
  const server = await createYoutubeHttpServer(handler)
  fixtures.push(server)
  const client = youtube({ version: 'v3', auth: apiKey, rootUrl: server.rootUrl })
  return { server, client }
}

afterEach(async () => {
  try {
    await Promise.all(fixtures.map((server) => server.close()))
  } finally {
    // Collect SDK and body rejections caused by fixture disconnection even when the test fails early.
    await Promise.allSettled(pendingOperations)
    fixtures.length = 0
    pendingOperations.length = 0
  }
})

describe('YouTube SDK communication', () => {
  it(caseTitle(cases.successfulRequest), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(responseText)
    })

    const response = await observe(client.videos.list(videoParams, requestOptions))
    const body = await observe(text(response.data))

    expect(response.status).toBe(200)
    expect(response.data).toBeInstanceOf(Readable)
    expect(body).toBe(responseText)
    expect(server.requests).toHaveLength(1)
    const request = server.requests[0]!
    expect(request.method).toBe('GET')
    expect(request.url.pathname).toBe('/youtube/v3/videos')
    expect(request.url.searchParams.getAll('id')).toEqual(videoParams.id)
    expect(request.url.searchParams.getAll('part')).toEqual(videoParams.part)
    expect(request.url.searchParams.getAll('key')).toEqual([apiKey])
  })

  it.each(
    caseRows(cases.httpFailure, {
      forbidden: 403,
      rateLimited: 429,
      serverError: 500,
      unavailable: 503,
    }),
  )('$name', async ({ data: status }) => {
    const errorText = JSON.stringify({ error: { code: status, message: 'fixture error' } })
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(errorText)
    })

    const response = await observe(client.videos.list(videoParams, requestOptions))
    const body = await observe(text(response.data))

    // Check all production options including validateStatus. A separate test isolates the retry flag.
    expect(response.status).toBe(status)
    expect(body).toBe(errorText)
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.networkRetry, {
      disabled: false,
      enabled: true,
    }),
  )('$name', async ({ data: retry }) => {
    let attempts = 0
    const { server, client } = await startFixture((request, response) => {
      attempts += 1
      if (attempts === 1) {
        request.socket.destroy()
        return
      }
      response.end(responseText)
    })

    // Vary only retry under the same disconnect conditions and leave retryConfig unset.
    const pending = observe(client.videos.list(videoParams, { ...requestOptions, retry }))
    if (retry) {
      const response = await pending
      expect(await observe(text(response.data))).toBe(responseText)
      expect(server.requests).toHaveLength(2)
    } else {
      await expect(pending).rejects.toBeDefined()
      expect(server.requests).toHaveLength(1)
    }
  })

  it.each(
    caseRows(cases.rawBody, {
      invalidJson: '{"items":',
      jsonString: JSON.stringify('a JSON string'),
    }),
  )('$name', async ({ data: body }) => {
    const { client } = await startFixture((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(body)
    })

    const response = await observe(client.videos.list(videoParams, requestOptions))
    expect(response.data).toBeInstanceOf(Readable)
    expect(await observe(text(response.data))).toBe(body)
  })

  it(caseTitle(cases.emptyBody), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(204)
      response.end()
    })

    const response = await observe(client.videos.list(videoParams, requestOptions))

    expect(response.status).toBe(204)
    // For HTTP 204 the SDK returns an empty string despite its stream overload's declared type.
    expect(response.data).toBe('')
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.readResult, {
      json: { status: 200, body: responseText },
      noContent: { status: 204, body: undefined },
    }),
  )('$name', async ({ data: { status, body } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(body)
    })

    const result = await requestYoutubeApi((options) => client.videos.list(videoParams, options))

    if (status === 204) {
      expect(result).toMatchObject({
        ok: false,
        error: { name: EN.YOUTUBE_BODY_ERROR, code: 3004 },
      })
    } else {
      expect(result).toStrictEqual(success(responseBody))
    }
    expect(server.requests.map(({ method, url }) => [method, url.pathname])).toEqual([
      ['GET', '/youtube/v3/videos'],
    ])
  })

  it(caseTitle(cases.splitUtf8Body), async () => {
    const bytes = Buffer.from(responseText)
    const splitAt = bytes.indexOf('日') + 1
    let markArrived!: (response: ServerResponse) => void
    const arrived = new Promise<ServerResponse>((resolve) => {
      markArrived = resolve
    })
    const { client } = await startFixture((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.write(bytes.subarray(0, splitAt))
      markArrived(response)
    })

    const response = await observe(client.videos.list(videoParams, requestOptions))
    const firstChunk = observe(once(response.data, 'data'))
    const body = observe(text(response.data))

    // Wait until the client receives the first part before sending the remainder of the split UTF-8 character.
    await firstChunk
    const outgoing = await arrived
    outgoing.end(bytes.subarray(splitAt))

    expect(await body).toBe(responseText)
  })

  it(caseTitle(cases.interruptedBody), async () => {
    let markArrived!: (response: ServerResponse) => void
    const arrived = new Promise<ServerResponse>((resolve) => {
      markArrived = resolve
    })
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(200, {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(responseText),
      })
      response.write('{"items":[')
      markArrived(response)
    })

    const response = await observe(client.videos.list(videoParams, requestOptions))
    const firstChunk = observe(once(response.data, 'data'))
    const body = observe(text(response.data))

    await firstChunk
    const outgoing = await arrived
    outgoing.destroy()

    await expect(body).rejects.toBeDefined()
    expect(response.data.destroyed).toBe(true)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.abortedBeforeRequest), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(responseText)
    })
    const reason = new Error('cancelled before sending')
    const signal = AbortSignal.abort(reason)

    await expect(
      observe(client.videos.list(videoParams, { ...requestOptions, signal })),
    ).rejects.toBeDefined()

    expect(signal.reason).toBe(reason)
    expect(server.requests).toHaveLength(0)
  })

  it.each(
    caseRows(cases.cancellation, {
      headers: 'headers' as const,
      body: 'body' as const,
    }),
  )('$name', async ({ data: phase }) => {
    let markArrived!: (response: ServerResponse) => void
    const arrived = new Promise<ServerResponse>((resolve) => {
      markArrived = resolve
    })
    let markClosed!: () => void
    const closed = new Promise<void>((resolve) => {
      markClosed = resolve
    })
    const { server, client } = await startFixture((_request, response) => {
      response.once('close', () => markClosed())
      if (phase === 'body') {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.write('{"items":[')
      }
      markArrived(response)
    })
    const controller = new AbortController()
    const reason = new Error('cancelled during ' + phase)
    const pending = observe(
      client.videos.list(videoParams, { ...requestOptions, signal: controller.signal }),
    )

    if (phase === 'headers') {
      const outgoing = await arrived
      expect(outgoing.headersSent).toBe(false)
      controller.abort(reason)
      await expect(pending).rejects.toBeDefined()
    } else {
      const response = await pending
      const firstChunk = observe(once(response.data, 'data'))
      const body = observe(text(response.data))
      await firstChunk
      controller.abort(reason)
      await expect(body).rejects.toBeDefined()
      expect(response.data.destroyed).toBe(true)
    }

    // Wait for the signal to close the network connection before fixture.close performs cleanup.
    await closed
    expect(controller.signal.aborted).toBe(true)
    expect(controller.signal.reason).toBe(reason)
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.deadline, {
      headers: 'headers' as const,
      body: 'body' as const,
    }),
  )(
    '$name',
    async ({ data: phase }) => {
      let markArrived!: () => void
      const arrived = new Promise<void>((resolve) => {
        markArrived = resolve
      })
      let markClosed!: () => void
      const closed = new Promise<void>((resolve) => {
        markClosed = resolve
      })
      const { server, client } = await startFixture((_request, response) => {
        response.once('close', () => markClosed())
        if (phase === 'body') {
          response.writeHead(200, { 'content-type': 'application/json' })
          response.write('{"items":[')
        }
        markArrived()
      })
      const controller = new AbortController()
      const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      const signal = AbortSignal.any([controller.signal, timeoutSignal])
      const pending = observe(client.videos.list(videoParams, { ...requestOptions, signal }))

      if (phase === 'headers') {
        await arrived
        await expect(pending).rejects.toBeDefined()
      } else {
        const response = await pending
        const firstChunk = observe(once(response.data, 'data'))
        const body = observe(text(response.data))
        await firstChunk
        // Wait for the original signal to expire without adding a deadline or SDK timeout.
        await expect(body).rejects.toBeDefined()
        expect(response.data.destroyed).toBe(true)
      }

      await closed
      expect(timeoutSignal.aborted).toBe(true)
      expect(controller.signal.aborted).toBe(false)
      expect(signal.reason).toBe(timeoutSignal.reason)
      expect(server.requests).toHaveLength(1)
    },
    DEADLINE_TEST_TIMEOUT_MS,
  )

  it(caseTitle(cases.concurrentCancellation), async () => {
    const responses = new Map<string, ServerResponse>()
    let markBothArrived!: () => void
    const bothArrived = new Promise<void>((resolve) => {
      markBothArrived = resolve
    })
    const { server, client } = await startFixture((request, response) => {
      const id = new URL(request.url ?? '/', 'http://127.0.0.1').searchParams.get('id')
      if (id !== null) {
        responses.set(id, response)
      }
      if (responses.size === 2) {
        markBothArrived()
      }
    })
    const controller = new AbortController()
    const first = observe(
      client.videos.list(videoParams, { ...requestOptions, signal: controller.signal }),
    )
    const second = observe(
      client.videos.list({ ...videoParams, id: [YTF.VIDEO_ID.HTTP_403] }, requestOptions),
    )

    // Wait for both requests to arrive and remain pending, then cancel only one.
    await bothArrived
    const firstResponse = responses.get(YTF.VIDEO_ID.DEFAULT)!
    const secondResponse = responses.get(YTF.VIDEO_ID.HTTP_403)!
    expect(firstResponse.writableEnded).toBe(false)
    expect(secondResponse.writableEnded).toBe(false)
    const firstClosed = observe(once(firstResponse, 'close'))
    controller.abort(new Error('cancel only the first request'))

    await expect(first).rejects.toBeDefined()
    await firstClosed
    expect(secondResponse.destroyed).toBe(false)
    secondResponse.end(responseText)

    const response = await second
    expect(await observe(text(response.data))).toBe(responseText)
    expect(server.requests).toHaveLength(2)
  })
})
