import { once } from 'node:events'
import type { RequestListener, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import { afterEach, describe, expect, it } from 'vitest'

import { caseRows, caseTitle } from '#test/cases/helpers'
import { youtubeClientSuite } from '#test/cases/integration/youtubeDataApi/youtubeClient'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = youtubeClientSuite.cases
const REQUEST_TIMEOUT_MS = 10_000
// 通信期限の検証が終了できなくなった場合の打切り．API の性能要件ではない．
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

/** 後始末中の拒否も回収する．成否の検証は各テストの await / expect が担当する． */
const observe = <T>(pending: Promise<T>): Promise<T> => {
  pendingOperations.push(pending)
  // 後段の同期を待っている間に失敗しても，未処理の拒否にしない．
  void pending.catch(() => {})
  return pending
}

/** 通信先だけを試験用サーバーへ向け，SDK の既定通信実装を利用する． */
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
    // 試験途中の失敗でも，fixture の切断に伴う SDK・本文の拒否を回収する．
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

    // validateStatus を含む本番用設定全体の確認．再試行フラグ単独の対照は下の試験で行う．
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

    // retryConfig は追加せず，同じ切断条件で retry だけを変える．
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
    // SDK の stream overload の型と異なり，204 の実際の data は空文字列になる．
    expect(response.data).toBe('')
    expect(server.requests).toHaveLength(1)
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

    // 前半が実際にクライアントへ届いてから，UTF-8 の途中で分けた後半を送る．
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

    // fixture.close() による切断ではなく，signal が実通信を閉じたことを待つ．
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
        // 新しい期限や SDK の timeout は追加せず，同じ signal の期限切れを待つ．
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

    // 両方の要求が未完了のまま到達したことを確認してから，一方だけを中止する．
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
