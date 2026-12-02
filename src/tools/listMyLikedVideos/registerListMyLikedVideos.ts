import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import { channelPlaylistPageInputSchema } from '#src/tools/playlistPagination/channelPlaylistPageInputSchema'
import { playlistItemsPageSchema } from '#src/tools/playlistPagination/playlistItemsPageSchema'
import type { RunTool } from '#src/tools/runTool'

import { handleListMyLikedVideos } from './handleListMyLikedVideos.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-my-liked-videos'

/**
 * Registers the tool that lists videos liked by the selected YouTube channel.
 *
 * @remarks
 * Registration is available before Google authorization. The shared runner calls
 * {@link handleListMyLikedVideos} after the SDK validates the input.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListMyLikedVideos = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List my liked YouTube videos',
      description:
        'List videos from the Liked videos playlist of the selected YouTube channel. ' +
        'For the first page, pass an empty object or specify pageSize. ' +
        'For each later page, pass only the previous nextCursor in cursor. ' +
        'A null nextCursor marks the end of the API results. ' +
        'YouTube may show additional liked videos.',
      inputSchema: channelPlaylistPageInputSchema,
      outputSchema: playlistItemsPageSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListMyLikedVideos(input, getActiveChannelClient, requestSignal),
      ),
  )
}
