import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { RunTool } from '#src/tools/runTool'

import { handleListPlaylistItems } from './handleListPlaylistItems.ts'
import { listPlaylistItemsInputSchema } from './schema/inputSchema.ts'
import { listPlaylistItemsOutputSchema } from './schema/structuredContentSchema.ts'

/** 登録と実行時のログで共有する Tool の名前． */
const TOOL_NAME = 'list-playlist-items'

/**
 * 選択中の YouTube チャンネルで閲覧できる再生リストの収録項目を読む Tool を MCP サーバーへ登録する．
 *
 * @remarks
 * Google 未連携でも登録できる．SDK が入力を検証した後，runTool が要求の中止シグナルを
 * {@link handleListPlaylistItems} に渡し，ハンドラーの結果を MCP 応答に変換する．
 *
 * @param server - Tool を登録する MCP サーバー．
 * @param getActiveChannelClient - ハンドラーが要求ごとに選択中のチャンネルの認可を取得する関数．
 * @param runTool - 同じサーバーの Tool で共有する実行関数．
 * @returns 登録を終え，値は返さない．
 * @throws 同名の Tool が登録済みの場合，SDK が Error を投げる．
 */
export const registerListPlaylistItems = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List YouTube playlist items',
      description:
        'List items in playlist order for a YouTube playlist accessible to the active channel. ' +
        'For the first page, pass a playlist ID or YouTube playlist page URL in playlist, ' +
        'with an optional pageSize. To list all items, keep calling this tool with only ' +
        'the previous nextCursor in cursor until nextCursor is null.',
      inputSchema: listPlaylistItemsInputSchema,
      outputSchema: listPlaylistItemsOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, ctx.mcpReq.signal, (requestSignal) =>
        handleListPlaylistItems(input, getActiveChannelClient, requestSignal),
      ),
  )
}
