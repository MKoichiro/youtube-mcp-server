import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleCreatePlaylist } from './handleCreatePlaylist.ts'
import { createPlaylistInputSchema } from './schema/inputSchema.ts'
import { createPlaylistOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'create-playlist'

/**
 * Registers the tool that creates an empty playlist for the selected YouTube channel.
 *
 * @remarks
 * The SDK validates the input and applies the default visibility before the shared runner calls
 * {@link handleCreatePlaylist}. The handler requests write access at execution time.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerCreatePlaylist = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Create a YouTube playlist',
      description:
        'Create an empty playlist for the selected YouTube channel and return its ID and URL. ' +
        'Provide a title and optionally a description and privacyStatus. The default is private. ' +
        'Repeated calls can create separate playlists with the same title. ' +
        'If the status is unconfirmed, check list-my-playlists before trying again.',
      inputSchema: createPlaylistInputSchema,
      outputSchema: createPlaylistOutputSchema,
      annotations: {
        readOnlyHint: false,
        // MCP treats an omitted destructiveHint as true, but this tool only creates a playlist.
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleCreatePlaylist(input, getActiveChannelClient, requestSignal),
      ),
  )
}
