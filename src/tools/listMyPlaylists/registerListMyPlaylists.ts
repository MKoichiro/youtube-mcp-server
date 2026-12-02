import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListMyPlaylists } from './handleListMyPlaylists.ts'
import { listMyPlaylistsInputSchema } from './schema/inputSchema.ts'
import { listMyPlaylistsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-my-playlists'

/**
 * Registers the tool that lists playlists owned by the active YouTube channel.
 *
 * @remarks
 * Registration is available before Google authorization. The SDK validates input and the shared runner calls {@link handleListMyPlaylists}.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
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
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListMyPlaylists(input, getActiveChannelClient, requestSignal),
      ),
  )
}
