import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { RunTool } from '#src/tools/runTool'

import { handleListMyPlaylists } from './handleListMyPlaylists.ts'
import { listMyPlaylistsInputSchema } from './schema/inputSchema.ts'
import { listMyPlaylistsOutputSchema } from './schema/structuredContentSchema.ts'

/** 登録と実行時のログで共有する Tool の名前． */
const TOOL_NAME = 'list-my-playlists'

/**
 * 選択中の YouTube チャンネルが所有する再生リストを読む Tool を MCP サーバーへ登録する．
 *
 * @remarks
 * Google 未連携でも登録できる．SDK が入力を検証した後，runTool が要求の中止シグナルを
 * {@link handleListMyPlaylists} に渡し，ハンドラーの結果を MCP 応答に変換する．
 *
 * @param server - Tool を登録する MCP サーバー．
 * @param getActiveChannelClient - ハンドラーが要求ごとに選択中のチャンネルの認可を取得する関数．
 * @param runTool - 同じサーバーの Tool で共有する実行関数．
 * @returns 登録を終え，値は返さない．
 * @throws 同名の Tool が登録済みの場合，SDK が Error を投げる．
 */
export const registerListMyPlaylists = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List my YouTube playlists',
      description:
        'List playlists owned by the active YouTube channel, including private playlists. ' +
        'For the first page, pass an empty object or specify pageSize. ' +
        'To list all playlists, keep calling this tool with only the previous nextCursor ' +
        'in cursor until nextCursor is null.',
      inputSchema: listMyPlaylistsInputSchema,
      outputSchema: listMyPlaylistsOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, ctx.mcpReq.signal, (requestSignal) =>
        handleListMyPlaylists(input, getActiveChannelClient, requestSignal),
      ),
  )
}
