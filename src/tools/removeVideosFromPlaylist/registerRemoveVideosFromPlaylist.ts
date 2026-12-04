import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleRemoveVideosFromPlaylist } from './handleRemoveVideosFromPlaylist.ts'
import { removeVideosFromPlaylistInputSchema } from './schema/inputSchema.ts'
import { removeVideosFromPlaylistOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'remove-videos-from-playlist'

/**
 * Registers the tool that removes selected entries from a playlist owned by the selected channel.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the channel selected at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerRemoveVideosFromPlaylist = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Remove entries from a YouTube playlist',
      description:
        'Remove selected entries from a playlist created by the selected YouTube channel. ' +
        'Pass the playlist ID or URL in playlist. Put each selected playlistItemId from ' +
        'list-playlist-items in playlistItemIds. If a video appears more than once, select ' +
        'the intended entries. ' +
        'Each distinct entry ID is processed once. The videos remain on YouTube. ' +
        'Check items and stopReason for partial results. If a removal is unconfirmed, ' +
        'read the playlist again before deciding whether to retry.',
      inputSchema: removeVideosFromPlaylistInputSchema,
      outputSchema: removeVideosFromPlaylistOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleRemoveVideosFromPlaylist(input, getActiveChannelClient, requestSignal),
      ),
  )
}
