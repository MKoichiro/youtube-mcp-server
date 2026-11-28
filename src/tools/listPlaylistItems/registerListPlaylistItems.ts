import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { RunTool } from '#src/tools/runTool'

import { handleListPlaylistItems } from './handleListPlaylistItems.ts'
import { listPlaylistItemsInputSchema } from './schema/inputSchema.ts'
import { listPlaylistItemsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-playlist-items'

/**
 * Registers the tool that lists items of a playlist visible to the selected channel.
 *
 * @remarks
 * Registration is available before Google authorization. The SDK validates input and the shared runner calls {@link handleListPlaylistItems}.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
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
