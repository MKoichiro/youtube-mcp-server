import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleDeletePlaylist } from './handleDeletePlaylist.ts'
import { deletePlaylistInputSchema } from './schema/inputSchema.ts'
import { deletePlaylistOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'delete-playlist'

/**
 * Registers the tool that deletes a playlist owned by the selected channel.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the channel selected at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerDeletePlaylist = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Delete a YouTube playlist',
      description:
        'Delete an entire playlist created by the selected YouTube channel. The videos remain on ' +
        'YouTube. Pass the intended playlist ID or URL in playlist. If several playlists have ' +
        'the same name, identify the intended one before calling this tool. To remove only ' +
        'selected entries, use remove-videos-from-playlist. If deletion is unconfirmed, ' +
        'check list-my-playlists before deciding whether to retry.',
      inputSchema: deletePlaylistInputSchema,
      outputSchema: deletePlaylistOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleDeletePlaylist(input, getActiveChannelClient, requestSignal),
      ),
  )
}
