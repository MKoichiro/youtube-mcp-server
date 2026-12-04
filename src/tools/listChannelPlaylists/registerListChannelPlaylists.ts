import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListChannelPlaylists } from './handleListChannelPlaylists.ts'
import { listChannelPlaylistsInputSchema } from './schema/inputSchema.ts'
import { listChannelPlaylistsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-channel-playlists'

/**
 * Registers the tool that lists public playlists for a specified YouTube channel.
 *
 * @param server - MCP server on which to register the tool.
 * @param apiKeyClient - Server API-key client used for handle lookups and playlist pages.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListChannelPlaylists = (
  server: McpServer,
  apiKeyClient: youtube_v3.Youtube,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List public playlists for a YouTube channel',
      description:
        'List one page of public playlists for a YouTube channel without Google login. ' +
        'For the first page, pass a channel ID, @handle, or supported channel URL in channel. ' +
        'The optional pageSize is 1 to 50 (default 50). For a video creator, use the channelId ' +
        'from get-video-info. If only a display name is known, ask for the channel URL. ' +
        'Even an empty page can have a nextCursor. Until nextCursor is null, pass only its ' +
        'value in cursor to read the next page. To read a playlist, pass its non-null ' +
        'playlistId in playlist to list-playlist-items.',
      inputSchema: listChannelPlaylistsInputSchema,
      outputSchema: listChannelPlaylistsOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListChannelPlaylists(input, apiKeyClient, requestSignal),
      ),
  )
}
