import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleAddVideosToPlaylist } from './handleAddVideosToPlaylist.ts'
import { addVideosToPlaylistInputSchema } from './schema/inputSchema.ts'
import { addVideosToPlaylistOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'add-videos-to-playlist'

/**
 * Registers the tool that adds videos to a playlist for the selected YouTube channel.
 *
 * @remarks
 * The SDK validates the input shape before the shared runner calls {@link handleAddVideosToPlaylist}.
 * The handler checks the destination and processes video references in input order.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerAddVideosToPlaylist = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Add videos to a YouTube playlist',
      description:
        'Add 1 to 10 videos in input order to a playlist created by the selected YouTube channel ' +
        'or to its Liked videos playlist. Pass the playlist and videos as IDs or URLs. ' +
        'Each occurrence of a repeated video is processed separately. ' +
        'Check items for individual results and stopReason for the reason processing stopped. ' +
        'If an item is unconfirmed, open playlistUrl before trying again.',
      inputSchema: addVideosToPlaylistInputSchema,
      outputSchema: addVideosToPlaylistOutputSchema,
      annotations: {
        readOnlyHint: false,
        // MCP treats an omitted destructiveHint as true, but this tool only adds playlist items.
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleAddVideosToPlaylist(input, getActiveChannelClient, requestSignal),
      ),
  )
}
