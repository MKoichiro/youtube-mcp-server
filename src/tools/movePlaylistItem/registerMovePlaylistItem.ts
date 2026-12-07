import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleMovePlaylistItem } from './handleMovePlaylistItem.ts'
import { movePlaylistItemInputSchema } from './schema/inputSchema.ts'
import { movePlaylistItemOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'move-playlist-item'

/**
 * Registers the tool that moves one entry within a playlist owned by the selected channel.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the channel selected at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerMovePlaylistItem = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Move an entry within a YouTube playlist',
      description:
        'Move one entry within a manually ordered playlist owned by the selected YouTube channel. ' +
        'Pass the playlist ID or URL in playlist and the playlistItemId from list-playlist-items. ' +
        'If the video appears more than once and the intended entry is unclear, ' +
        'show the current positions and ask which entry to move. ' +
        'Pass its new position in playlistPosition, counting from 1. ' +
        'If the result is unconfirmed, use list-playlist-items to check the current position ' +
        'of the same playlistItemId before deciding whether to retry.',
      inputSchema: movePlaylistItemInputSchema,
      outputSchema: movePlaylistItemOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleMovePlaylistItem(input, getActiveChannelClient, requestSignal),
      ),
  )
}
