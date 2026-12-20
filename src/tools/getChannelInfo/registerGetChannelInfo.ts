import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleGetChannelInfo } from './handleGetChannelInfo.ts'
import { getChannelInfoInputSchema } from './schema/inputSchema.ts'
import { getChannelInfoOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'get-channel-info'

/**
 * Registers public channel details on an MCP server.
 *
 * @param server - MCP instance on which to register the tool.
 * @param youtubeClient - API-key client for public channel lookups.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerGetChannelInfo = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Get public YouTube channel details',
      description:
        'Get public channel details without Google login. Pass 1 to 50 IDs, @handles or channel URLs ' +
        'in channels, with at most 10 distinct handles. Use id from a search-youtube channel result ' +
        'or channelId from list-my-subscriptions. Set includeLocalizations for translations and ' +
        'descriptionMaxChars to limit each description (default 500). Results keep input order and ' +
        'duplicates. Check each error, including partial results when isError is true.',
      inputSchema: getChannelInfoInputSchema,
      outputSchema: getChannelInfoOutputSchema,
      annotations: { readOnlyHint: true },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleGetChannelInfo(input, youtubeClient, requestSignal),
      ),
  )
}
