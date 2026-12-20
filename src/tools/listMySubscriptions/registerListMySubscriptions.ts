import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListMySubscriptions } from './handleListMySubscriptions.ts'
import { listMySubscriptionsInputSchema } from './schema/inputSchema.ts'
import { listMySubscriptionsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-my-subscriptions'

/**
 * Registers one page of the selected channel’s subscriptions on an MCP server.
 *
 * @param server - MCP instance on which to register the tool.
 * @param getActiveChannelClient - Provides read access to the selected channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListMySubscriptions = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List my YouTube subscriptions',
      description:
        'List one page of subscriptions for the active channel. Requires Google login. ' +
        'Choose order, pageSize (1 to 50) and descriptionMaxChars (default 500) on the first call. ' +
        'Pass only nextCursor as cursor to continue. A null nextCursor ends the listing. ' +
        'Check exceedsListingLimit for a reported total above 1,000. A subscription may be missing ' +
        'from the list. Use check-my-subscriptions to verify specific channels.',
      inputSchema: listMySubscriptionsInputSchema,
      outputSchema: listMySubscriptionsOutputSchema,
      annotations: { readOnlyHint: true },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListMySubscriptions(input, getActiveChannelClient, requestSignal),
      ),
  )
}
