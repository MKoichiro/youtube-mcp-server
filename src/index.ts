import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { z } from 'zod'
import { getVideoInfo } from './tools/getVideoInfo.ts'

// MCP クライアントへ返す structuredContent の形式．
const videoInfoOutputSchema = z.object({
  videoId: z.string(),
  title: z.string().nullable(),
  channelId: z.string().nullable(),
  channelTitle: z.string().nullable(),
  description: z.string().nullable(),
  publishedDate: z.string().nullable().describe('Publication date in ISO 8601 format.'),
  durationSeconds: z.number().int().nonnegative().nullable().describe('Duration in seconds.'),
  thumbnails: z
    .array(
      z.object({
        url: z.string(),
        width: z.number().int().nonnegative().nullable(),
        height: z.number().int().nonnegative().nullable(),
      }),
    )
    .nullable(),
  normalizedVideoUrl: z.string(),
})

/**
 * API キーを確認し，get-video-info を公開する stdio サーバーを起動する．
 *
 * @remarks
 * API キーが未設定または空白のみの場合は，終了コードを 1 にして起動を中止する．
 * stdout は MCP 通信用とし，エラーログは stderr へ出力する．
 */
const main = (): void => {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim()
  if (!apiKey) {
    console.error(
      `Invalid configuration: YOUTUBE_API_KEY is required. (function: ${main.name} code: XXX)`,
    )
    process.exitCode = 1
    return
  }

  serveStdio(
    () => {
      const server = new McpServer({
        name: 'youtube-mcp-server',
        version: '0.1.0',
      })

      server.registerTool(
        'get-video-info',
        {
          title: 'Get YouTube video information',
          description: 'Get metadata for a public YouTube video from a video URL or video ID.',
          inputSchema: z.object({
            video: z
              .string()
              .describe('A YouTube watch URL, youtu.be URL, or 11-character video ID.'),
          }),
          outputSchema: videoInfoOutputSchema,
          annotations: {
            readOnlyHint: true,
          },
        },
        ({ video }) => getVideoInfo(video, apiKey),
      )

      return server
    },
    {
      onerror: () => {
        console.error(
          `MCP error: Failed to process the MCP connection. (function: ${main.name} code: XXX)`,
        )
      },
    },
  )
}

main()
