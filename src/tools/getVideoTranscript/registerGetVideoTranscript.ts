import type { McpServer } from '@modelcontextprotocol/server'

import type { RunTool } from '#src/tools/runTool'

import {
  type GetVideoTranscriptDependencies,
  handleGetVideoTranscript,
} from './handleGetVideoTranscript.ts'
import { getVideoTranscriptInputSchema } from './schema/inputSchema.ts'
import { getVideoTranscriptOutputSchema } from './schema/structuredContentSchema.ts'

/** 登録と実行時のログで共有する Tool の名前． */
const TOOL_NAME = 'get-video-transcript'

/**
 * 公開動画の時刻付き字幕をページ単位で返す Tool を MCP サーバーへ登録する．
 *
 * @remarks
 * SDK が入力を検証した後，要求の中止シグナルを runTool に渡す．
 * {@link handleGetVideoTranscript} が初回と続きの取得を振り分け，runTool が結果を MCP 応答に変換する．
 *
 * @param server - Tool を登録する MCP サーバー．
 * @param dependencies - YouTube クライアント，字幕の保持領域，後片付けの登録先．
 * @param runTool - 同じサーバーの Tool で共有する実行関数．
 * @throws 同名の Tool が登録済みの場合，SDK が Error を投げる．
 */
export const registerGetVideoTranscript = (
  server: McpServer,
  dependencies: GetVideoTranscriptDependencies,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Get YouTube video transcript',
      description:
        'Get existing timestamped subtitles for one public YouTube video. ' +
        'For the first page, pass a video ID or supported YouTube URL in video. ' +
        'For each following page, pass only the previous nextCursor value in cursor. ' +
        'A null nextCursor marks the last page.',
      inputSchema: getVideoTranscriptInputSchema,
      outputSchema: getVideoTranscriptOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, ctx.mcpReq.signal, (requestSignal) =>
        handleGetVideoTranscript(input, dependencies, requestSignal),
      ),
  )
}
