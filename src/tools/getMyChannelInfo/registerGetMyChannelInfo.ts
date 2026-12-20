import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleGetMyChannelInfo } from './handleGetMyChannelInfo.ts'
import { getMyChannelInfoInputSchema } from './schema/inputSchema.ts'
import { getMyChannelInfoOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'get-my-channel-info'

/**
 * Registers the selected channel’s owner details on an MCP server.
 *
 * @param server - MCP instance on which to register the tool.
 * @param getActiveChannelClient - Provides read access to the selected channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerGetMyChannelInfo = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Get my YouTube channel details',
      description:
        'Get details for the one active channel, including ownerOnly fields. Requires Google login. ' +
        'Use list-connected-channels to check the selection. Set includeLocalizations for translations ' +
        'and descriptionMaxChars to limit each description (default 500). Use get-channel-info for ' +
        'other channels. A failed call returns no channel details.',
      inputSchema: getMyChannelInfoInputSchema,
      outputSchema: getMyChannelInfoOutputSchema,
      annotations: { readOnlyHint: true },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleGetMyChannelInfo(input, getActiveChannelClient, requestSignal),
      ),
  )
}
