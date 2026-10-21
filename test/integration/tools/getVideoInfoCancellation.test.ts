import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../../src/logging/index.ts'
import { registerGetVideoInfo } from '../../../src/tools/registerGetVideoInfo.ts'
import { SERVER_INFO } from '../../../src/serverInfo.ts'
import { getVideoInfoCancellationSuite } from '../../cases/integration/tools/getVideoInfoCancellation.ts'
import { caseRows } from '../../cases/helpers.ts'
import { YTF } from '../../fixtures/youtube.ts'

const cases = getVideoInfoCancellationSuite.cases

vi.mock('../../../src/logging/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../src/logging/index.ts')>()),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

const fetchMock = vi.fn<typeof fetch>()

let client: Client
let server: McpServer

beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', fetchMock)

  client = new Client({
    name: 'tool-cancellation-test',
    version: '1.0.0',
  })
  server = new McpServer(SERVER_INFO)
  registerGetVideoInfo(server, YTF.API_KEY.DUMMY)

  // クライアントとサーバーの SDK を，メモリ内の通信路で接続する．
  // キャンセル通知や接続終了の処理は，SDK の実装を使う．
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MCP request cancellation', () => {
  it.each(
    caseRows(cases.propagation, {
      clientAbort: 'abort' as const,
      connectionClose: 'close' as const,
    }),
  )('$name', async ({ data: mode }) => {
    // fetch の開始を待つための Promise．
    // 到達前にキャンセルしてしまうと，通信への伝播を検証できないため用意する．
    const started = new Promise<AbortSignal>((resolve) => {
      fetchMock.mockImplementation((_input, options) => {
        const signal = options?.signal
        if (!signal) {
          return Promise.reject(new Error('Expected a fetch signal'))
        }

        return new Promise<Response>((_resolve, reject) => {
          signal.addEventListener(
            'abort',
            () => reject(new DOMException('I/O was aborted', 'AbortError')),
            { once: true },
          )
          resolve(signal)
        })
      })
    })

    // クライアント側の Promise の拒否だけでは，
    // サーバー側の処理終了までは確認できない．Tool 完了ログも待つ．
    const completed = new Promise<void>((resolve) => {
      vi.mocked(logger.info).mockImplementation((event) => {
        if (event === 'tool.completed') resolve()
      })
    })

    const controller = new AbortController()
    const pending = client.callTool(
      {
        name: 'get-video-info',
        arguments: { video: YTF.VIDEO_ID.DEFAULT },
      },
      { signal: controller.signal },
    )

    // Client SDK のエラー名は，アプリ側の失敗分類とは別のもの．
    // AbortError という名前には固定せず，要求が拒否されたことを確認する．
    const rejected = expect(pending).rejects.toBeDefined()
    const fetchSignal = await started

    expect(fetchSignal.aborted).toBe(false)

    if (mode === 'abort') {
      controller.abort('private-cancellation-reason')
    } else {
      await client.close()
    }

    await Promise.all([rejected, completed])

    expect(fetchSignal.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledOnce()

    // 完了ログの項目を厳密に比較する．
    // 中止理由・例外・API キーなどが紛れ込んでいないことも確認する．
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['tool.started'],
      ['youtube.request.started'],
      [
        'youtube.request.completed',
        {
          outcome: 'cancelled',
          durationMs: expect.any(Number) as unknown,
        },
      ],
    ])
    expect(vi.mocked(logger.info).mock.calls).toEqual([
      [
        'tool.completed',
        {
          outcome: 'cancelled',
          durationMs: expect.any(Number) as unknown,
        },
      ],
    ])
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })
})
