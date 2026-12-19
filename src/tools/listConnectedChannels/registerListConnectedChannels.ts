import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import type { ReadConnectedChannels } from '#src/auth/channelAccess/readConnectedChannels'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListConnectedChannels } from './handleListConnectedChannels.ts'
import { listConnectedChannelsInputSchema } from './schema/inputSchema.ts'
import { listConnectedChannelsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-connected-channels'

/**
 * Registers the tool to list connected YouTube channels.
 *
 * @param server - MCP server on which to register the tool.
 * @param youtubeClient - Shared API-key client for public channel titles.
 * @param readConnectedChannels - Reads the registrations and selection on demand.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListConnectedChannels = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
  readConnectedChannels: ReadConnectedChannels,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List connected YouTube channels',
      description:
        'List the channels linked in this server environment and the activeChannelId used for posting. ' +
        'An empty list means no channels are linked. A null channelTitle means the public name ' +
        'was unavailable. A failed name lookup can still return channel IDs with an error. ' +
        'Confirm the channel by ID with the user. Switch channels in the terminal, then list again.',
      inputSchema: listConnectedChannelsInputSchema,
      outputSchema: listConnectedChannelsOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (_input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListConnectedChannels(youtubeClient, readConnectedChannels, requestSignal),
      ),
  )
}
