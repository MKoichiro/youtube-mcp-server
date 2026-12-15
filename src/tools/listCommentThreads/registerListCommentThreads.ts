import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListCommentThreads } from './handleListCommentThreads.ts'
import { listCommentThreadsInputSchema } from './schema/inputSchema.ts'
import { listCommentThreadsOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-comment-threads'

/**
 * Registers the tool that lists published parent comments for a video or channel.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves authorization for the channel selected at request time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListCommentThreads = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List YouTube parent comments',
      description:
        'List one page of published parent comments as the active YouTube channel. ' +
        'For the first page, pass either video or channel. The default order is time. ' +
        'Only video supports relevance. Each row includes the videoId, threadId and ' +
        'parentCommentId. Pass parentCommentId to list-comment-replies to read the replies. ' +
        'To continue this list, pass only its nextCursor in cursor, ' +
        'even after an empty page. A null nextCursor marks the last page.',
      inputSchema: listCommentThreadsInputSchema,
      outputSchema: listCommentThreadsOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListCommentThreads(input, getActiveChannelClient, requestSignal),
      ),
  )
}
