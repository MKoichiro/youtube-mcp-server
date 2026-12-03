import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListPlaylistItems } from './handleListPlaylistItems.ts'
import { listPlaylistItemsInputSchema } from './schema/inputSchema.ts'
import { listPlaylistItemsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-playlist-items'

/**
 * Registers the tool that lists playlist items and continues using the cursor's authentication method.
 *
 * @remarks
 * Registration is available before Google authorization. The SDK validates input and the shared runner calls {@link handleListPlaylistItems}.
 *
 * @param server - MCP server on which to register the tool.
 * @param apiKeyClient - Shared client for first pages and API-key continuations.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if a tool name is already registered.
 */
export const registerListPlaylistItems = (
  server: McpServer,
  apiKeyClient: youtube_v3.Youtube,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List YouTube playlist items',
      description:
        'List items in playlist order. Public playlists can be read without Google login. ' +
        'If YouTube reports that the playlist is inaccessible or not found on the first page, ' +
        'the server tries that page once with the selected YouTube channel. ' +
        'Later pages use the same authentication method. ' +
        'For the first page, pass a playlist ID or supported YouTube playlist page URL in playlist, ' +
        'with an optional pageSize. To list all items, keep calling this tool with only ' +
        'the previous nextCursor in cursor until nextCursor is null. ' +
        'To find every occurrence of specific videos, pass playlist and match (1 to 10 video IDs ' +
        'or URLs) together. The response includes entries in playlist order, a null nextCursor, ' +
        'and inputErrors for invalid video references.',
      inputSchema: listPlaylistItemsInputSchema,
      outputSchema: listPlaylistItemsOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListPlaylistItems(input, apiKeyClient, getActiveChannelClient, requestSignal),
      ),
  )
}
