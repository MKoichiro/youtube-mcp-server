import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleSearchYoutube } from './handleSearchYoutube.ts'
import { searchYoutubeInputSchema } from './schema/inputSchema.ts'
import { searchYoutubeOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'search-youtube'

/**
 * Registers public YouTube search on an MCP server.
 *
 * @param server - MCP instance on which to register the tool.
 * @param apiKeyClient - Server API-key client for public searches and handle lookups.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerSearchYoutube = (
  server: McpServer,
  apiKeyClient: youtube_v3.Youtube,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Search public YouTube videos, channels and playlists',
      description:
        'Search public YouTube videos, channels and playlists without Google login. ' +
        'For the first page, provide q, types, a filter or order. Video filters such as ' +
        'videoCaption and eventType require videos only. Omit types to infer the targets. ' +
        'Use channel for a publishing channel ID, URL or @handle. ' +
        'To continue, pass only the previous nextCursor in cursor, even after an empty page. ' +
        'Stop when nextCursor is null. Use each item’s type and id to request details with ' +
        'get-video-info, get-channel-info, list-channel-playlists or list-playlist-items.',
      inputSchema: searchYoutubeInputSchema,
      outputSchema: searchYoutubeOutputSchema,
      annotations: { readOnlyHint: true },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleSearchYoutube(input, apiKeyClient, requestSignal),
      ),
  )
}
