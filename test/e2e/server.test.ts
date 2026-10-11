import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Client, type CallToolResult } from '@modelcontextprotocol/client'
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const serverPath = fileURLToPath(new URL('../../dist/index.js', import.meta.url))
const fixtureUrl = new URL('../fixtures/mockYoutubeFetch.ts', import.meta.url).href
const requestOptions = { timeout: 3_000 }

const expectToolError = (result: CallToolResult, messagePart: string): void => {
  expect(result.isError).toBe(true)
  expect(result.structuredContent).toBeUndefined()
  expect(result.content).toHaveLength(1)

  const content = result.content[0]
  if (!content || content.type !== 'text') {
    throw new Error('Expected a text content block.')
  }

  expect(content.text).toContain(messagePart)
}

describe('MCP server over stdio', () => {
  let client: Client
  let transport: StdioClientTransport

  beforeEach(async () => {
    client = new Client({ name: 'youtube-mcp-e2e', version: '1.0.0' })
    transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--import', fixtureUrl, serverPath],
      env: { YOUTUBE_API_KEY: 'e2e-dummy-key' },
      stderr: 'pipe',
    })

    let stderr = ''
    transport.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })

    try {
      await client.connect(transport, { timeout: 5_000 })
    } catch (error) {
      throw new Error(`Failed to connect to the test server.\n${stderr}`, { cause: error })
    }
  }, 10_000)

  afterEach(async () => {
    try {
      await client.close()
    } finally {
      await transport.close()
    }
  }, 10_000)

  // 正常：stdio 接続したサーバーから，get-video-info と入出力スキーマが公開されることを確認する．
  it('publishes get-video-info with its input and output schemas', async () => {
    // サーバー名が一致し，video を必須文字列とする入力スキーマとオブジェクト型の出力スキーマが取得できる．
    expect(client.getServerVersion()).toMatchObject({ name: 'youtube-mcp-server' })

    const result = await client.listTools(undefined, requestOptions)
    const tool = result.tools.find((entry) => entry.name === 'get-video-info')

    expect(tool).toBeDefined()
    expect(tool?.inputSchema).toMatchObject({
      type: 'object',
      required: ['video'],
      properties: { video: { type: 'string' } },
    })
    expect(tool?.outputSchema).toMatchObject({ type: 'object' })
  }, 10_000)

  // 正常：動画 URL を MCP 経由で渡し，サーバープロセスから整形済みの動画情報を取得できることを確認する．
  it('returns video information through MCP', async () => {
    // 一覧取得で，クライアントにも出力スキーマを認識させる．
    await client.listTools(undefined, requestOptions)

    const result = await client.callTool(
      {
        name: 'get-video-info',
        arguments: { video: 'https://youtu.be/dQw4w9WgXcQ?t=90' },
      },
      requestOptions,
    )

    const expected = {
      videoId: 'dQw4w9WgXcQ',
      title: 'E2E video',
      channelId: 'test-channel-id',
      channelTitle: 'E2E channel',
      description: 'E2E description.',
      publishedDate: '2026-01-02T03:04:05.000Z',
      durationSeconds: 90,
      thumbnails: [{ url: 'https://example.com/thumbnail.jpg', width: 120, height: 90 }],
      normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    }

    // isError が false になり，期待する動画情報が構造化データと同内容の JSON テキストで返る．
    expect(result.isError).toBe(false)
    expect(result.structuredContent).toEqual(expected)
    expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(expected) }])
  }, 10_000)

  // 異常：video に数値を渡し，登録された入力スキーマによって文字列以外が拒否されることを確認する．
  it('rejects a non-string video through the registered input schema', async () => {
    const result = await client.callTool(
      { name: 'get-video-info', arguments: { video: 123 } },
      requestOptions,
    )

    // Input validation error: を含むエラーテキストが 1 件返り，structuredContent は付かない．
    expectToolError(result, 'Input validation error:')
  }, 10_000)

  // 準正常：不正な動画入力の後に有効な動画 ID を送り，同じ接続でリクエスト処理を継続できることを確認する．
  it('continues serving requests after an invalid video input', async () => {
    const failed = await client.callTool(
      { name: 'get-video-info', arguments: { video: 'not-a-valid-video' } },
      requestOptions,
    )

    // 最初は Input error: を含むエラーになり，続く呼び出しは成功して指定した動画 ID の情報が返る．
    expectToolError(failed, 'Input error:')

    // 同じ接続・同じサーバープロセスを使い続ける．
    const recovered = await client.callTool(
      { name: 'get-video-info', arguments: { video: 'dQw4w9WgXcQ' } },
      requestOptions,
    )

    expect(recovered.isError).toBe(false)
    expect(recovered.structuredContent).toMatchObject({ videoId: 'dQw4w9WgXcQ' })
  }, 10_000)

  // 異常：API が HTTP 403 を返す動画 ID を指定し，取得失敗が MCP クライアントへ伝わることを確認する．
  it('returns a tool error when the YouTube API responds with HTTP 403', async () => {
    const result = await client.callTool(
      { name: 'get-video-info', arguments: { video: 'aaaaaaaaaaa' } },
      requestOptions,
    )

    // 403 を含むエラーテキストが 1 件返り，structuredContent は付かない．
    expectToolError(result, '403')
  }, 10_000)
})

describe('MCP server startup', () => {
  // 異常：API キーを渡さずにサーバーを起動し，必須環境変数の不足で終了することを確認する．
  it('exits with an error when YOUTUBE_API_KEY is missing', () => {
    const result = spawnSync(process.execPath, [serverPath], {
      // API キーを含まない，SDK の既定の環境変数だけを渡す．
      env: getDefaultEnvironment(),
      encoding: 'utf8',
      timeout: 5_000,
    })

    // プロセス起動自体は成功し，終了コード 1 と API キー不足の標準エラー出力だけが返る．
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('YOUTUBE_API_KEY is required.')
  }, 10_000)
})
