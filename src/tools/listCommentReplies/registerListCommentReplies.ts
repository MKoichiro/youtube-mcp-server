import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListCommentReplies } from './handleListCommentReplies.ts'
import { listCommentRepliesInputSchema } from './schema/inputSchema.ts'
import { listCommentRepliesOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-comment-replies'

/**
 * Registers the tool that lists published replies to a parent comment.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListCommentReplies = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List YouTube comment replies',
      description:
        'List one page of published replies as the active YouTube channel. ' +
        'For the first page, pass the parentCommentId returned by list-comment-threads. ' +
        'To continue this list, pass only its nextCursor in cursor, even after an empty page. ' +
        'A null nextCursor marks the last page.',
      inputSchema: listCommentRepliesInputSchema,
      outputSchema: listCommentRepliesOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListCommentReplies(input, getActiveChannelClient, requestSignal),
      ),
  )
}
