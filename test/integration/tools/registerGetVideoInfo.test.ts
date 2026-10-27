import type { youtube_v3 } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer, type RegisteredTool } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { SERVER_INFO } from '#src/serverInfo'
import { getVideoInfo } from '#src/tools/getVideoInfo'
import { registerGetVideoInfo } from '#src/tools/registerGetVideoInfo'
import { createYoutubeClient } from '#src/youtube/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerGetVideoInfoSuite } from '#test/cases/integration/tools/registerGetVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = registerGetVideoInfoSuite.cases

// 取得処理だけを置き換え，登録したスキーマの検証と MCP 要求・応答は実 SDK で確認する．
vi.mock('#src/tools/getVideoInfo')
const getVideoInfoMock = vi.mocked(getVideoInfo)
const output = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  title: null,
  channelId: null,
  channelTitle: null,
  description: null,
  publishedAt: null,
  durationSeconds: null,
  thumbnails: [],
  normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
}

let youtubeClient: youtube_v3.Youtube
let client: Client
let server: McpServer
let registeredTool: RegisteredTool
let waitForGetVideoInfo: ReturnType<typeof registerGetVideoInfo>

beforeEach(async () => {
  getVideoInfoMock.mockReset()
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // 登録した Tool が誤って SDK を直接呼んでも，実際の API へ通信しない．
  vi.spyOn(youtubeClient.videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })
  getVideoInfoMock.mockResolvedValue({
    isError: false,
    structuredContent: output,
    content: [{ type: 'text', text: JSON.stringify(output) }],
  })
  client = new Client({ name: 'tool-registration-test', version: '1.0.0' })
  server = new McpServer(SERVER_INFO)
  const registerTool = vi.spyOn(server, 'registerTool')
  waitForGetVideoInfo = registerGetVideoInfo(server, youtubeClient)
  const registration = registerTool.mock.results[0]
  if (registration?.type !== 'return') {
    throw new Error('Expected a registered tool.')
  }
  registeredTool = registration.value
  registerTool.mockRestore()
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  try {
    await Promise.all([client.close(), server.close()])
  } finally {
    vi.restoreAllMocks()
  }
})

describe('registerGetVideoInfo', () => {
  // 登録だけでは取得しない．入力には video だけを公開し，サーバー設定の API キーを要求しない．
  it(caseTitle(cases.toolDefinition), async () => {
    const { tools } = await client.listTools()

    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({
      name: 'get-video-info',
      title: 'Get YouTube video information',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        required: ['video'],
        properties: { video: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        required: Object.keys(output),
      },
    })
    expect(Object.keys(tools[0]?.inputSchema.properties ?? {})).toEqual(['video'])
    expect(Object.keys(tools[0]?.outputSchema?.properties ?? {})).toEqual(Object.keys(output))
    expect(JSON.stringify(tools)).not.toContain(YTF.API_KEY.DUMMY)
    expect(getVideoInfoMock).not.toHaveBeenCalled()
  })

  // クライアントの video，共有 YouTube クライアント，SDK の signal を実行関数へ渡す．
  it(caseTitle(cases.serverApiKey), async () => {
    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { video: YTF.VIDEO_ID.DEFAULT, apiKey: 'client-supplied-key' },
    })

    expect(getVideoInfoMock).toHaveBeenCalledExactlyOnceWith(
      YTF.VIDEO_ID.DEFAULT,
      youtubeClient,
      expect.any(AbortSignal) as unknown,
    )
    expect(getVideoInfoMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expect(result).toMatchObject({
      isError: false,
      structuredContent: output,
      content: [{ type: 'text', text: JSON.stringify(output) }],
    })
  })

  // 入力型：欠落・数値・null は文字列の契約に反するため，取得処理へ届く前に拒否する．
  it.each(
    caseRows(cases.invalidInputType, {
      missingVideo: { arguments: {} },
      numericVideo: { arguments: { video: 123 } },
      nullVideo: { arguments: { video: null } },
    }),
  )('$name', async ({ data: { arguments: args } }) => {
    const result = await client.callTool({ name: 'get-video-info', arguments: args })

    expectMcpErrorContaining(result, 'Input validation error:')
    expect(getVideoInfoMock).not.toHaveBeenCalled()
  })

  // 入力値：空文字は文字列型の検証を通し，URL・ID の妥当性は getVideoInfo に委ねる．
  it(caseTitle(cases.emptyVideo), async () => {
    const failure = { isError: true, content: [{ type: 'text' as const, text: 'Invalid video' }] }
    getVideoInfoMock.mockResolvedValue(failure)

    const result = await client.callTool({ name: 'get-video-info', arguments: { video: '' } })

    expect(getVideoInfoMock).toHaveBeenCalledExactlyOnceWith(
      '',
      youtubeClient,
      expect.any(AbortSignal) as unknown,
    )
    expect(getVideoInfoMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expectMcpErrorContaining(result, 'Invalid video')
  })

  // 回帰：入力検証中に接続が閉じた要求は，待機完了後にも取得処理を始めない．
  it(caseTitle(cases.cancelledBeforeHandler), async () => {
    let markValidationStarted!: () => void
    let resumeValidation!: () => void
    const validationStarted = new Promise<void>((resolve) => {
      markValidationStarted = resolve
    })
    const validationResumed = new Promise<void>((resolve) => {
      resumeValidation = resolve
    })
    registeredTool.update({
      paramsSchema: z.object({ video: z.string() }).refine(async () => {
        markValidationStarted()
        await validationResumed
        return true
      }),
    })

    const pending = client.callTool({
      name: 'get-video-info',
      arguments: { video: YTF.VIDEO_ID.DEFAULT },
    })
    const rejected = expect(pending).rejects.toBeDefined()

    try {
      await validationStarted
      await server.close()
      await waitForGetVideoInfo()
      resumeValidation()
      // 検証と実行関数の Promise が進むまで待ち，早すぎる未呼出し判定を避ける．
      await new Promise<void>((resolve) => setImmediate(resolve))
      await rejected
      expect(getVideoInfoMock).not.toHaveBeenCalled()
    } finally {
      resumeValidation()
    }
  })

  // 出力型：null を許す項目もキーは必須であり，整数・非負という制約を SDK に伝える．
  it.each(
    caseRows(cases.invalidOutput, {
      missingFields: { value: { videoId: YTF.VIDEO_ID.DEFAULT } },
      nullThumbnails: { value: { ...output, thumbnails: null } },
      negativeDuration: { value: { ...output, durationSeconds: -1 } },
      fractionalDuration: { value: { ...output, durationSeconds: 1.5 } },
      negativeThumbnailWidth: {
        value: {
          ...output,
          thumbnails: [{ url: 'https://example.com/image.jpg', width: -1, height: 0 }],
        },
      },
      fractionalThumbnailHeight: {
        value: {
          ...output,
          thumbnails: [{ url: 'https://example.com/image.jpg', width: 0, height: 1.5 }],
        },
      },
    }),
  )('$name', async ({ data: { value } }) => {
    getVideoInfoMock.mockResolvedValue({
      isError: false,
      structuredContent: value,
      content: [{ type: 'text', text: JSON.stringify(value) }],
    })

    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { video: YTF.VIDEO_ID.DEFAULT },
    })

    expectMcpErrorContaining(result, 'Output validation error:')
  })

  // 境界値：0 秒・0 ピクセルと取得不能な null は，負数と区別して成功応答として許可する．
  it(caseTitle(cases.zeroAndNullableOutput), async () => {
    const value = {
      ...output,
      durationSeconds: 0,
      thumbnails: [{ url: 'https://example.com/image.jpg', width: 0, height: null }],
    }
    getVideoInfoMock.mockResolvedValue({
      isError: false,
      structuredContent: value,
      content: [{ type: 'text', text: JSON.stringify(value) }],
    })

    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { video: YTF.VIDEO_ID.DEFAULT },
    })

    expect(result.isError).toBe(false)
    expect(result.structuredContent).toEqual(value)
  })
})
