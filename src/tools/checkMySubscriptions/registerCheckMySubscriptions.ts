import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleCheckMySubscriptions } from './handleCheckMySubscriptions.ts'
import { checkMySubscriptionsInputSchema } from './schema/inputSchema.ts'
import { checkMySubscriptionsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'check-my-subscriptions'

/**
 * Registers targeted subscription checks for the selected channel on an MCP server.
 *
 * @param server - MCP instance on which to register the tool.
 * @param youtubeClient - API-key client for public channel lookups.
 * @param getActiveChannelClient - Provides read access to the selected channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerCheckMySubscriptions = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Check my YouTube subscriptions',
      description:
        'Check whether the active channel subscribes to 1 to 50 IDs, @handles or channel URLs ' +
        'without paging through list-my-subscriptions. Requires Google login. Use at most 10 distinct ' +
        'handles. Set descriptionMaxChars to limit each description (default 500). Results keep input ' +
        'order and duplicates. Only notSubscribed rules out a subscription. For unknown results, ' +
        'inspect the error. Keep confirmed results even when isError is true.',
      inputSchema: checkMySubscriptionsInputSchema,
      outputSchema: checkMySubscriptionsOutputSchema,
      annotations: { readOnlyHint: true },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleCheckMySubscriptions(input, youtubeClient, getActiveChannelClient, requestSignal),
      ),
  )
}
