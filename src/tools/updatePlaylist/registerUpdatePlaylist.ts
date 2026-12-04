import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleUpdatePlaylist } from './handleUpdatePlaylist.ts'
import { updatePlaylistInputSchema } from './schema/inputSchema.ts'
import { updatePlaylistOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'update-playlist'

/**
 * Registers the tool that edits a playlist owned by the selected channel.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the channel selected at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerUpdatePlaylist = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Update a YouTube playlist',
      description:
        'Update a playlist created by the selected YouTube channel. Pass its ID or URL in playlist ' +
        'and at least one of title, description, or privacyStatus. Omitted fields are preserved. ' +
        'Pass an empty description to clear it. If the playlist changed during the update ' +
        'or the result is unconfirmed, check the current playlist before deciding whether to retry.',
      inputSchema: updatePlaylistInputSchema,
      outputSchema: updatePlaylistOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleUpdatePlaylist(input, getActiveChannelClient, requestSignal),
      ),
  )
}
