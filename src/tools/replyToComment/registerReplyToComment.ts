import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleReplyToComment } from './handleReplyToComment.ts'
import { replyToCommentInputSchema } from './schema/inputSchema.ts'
import { replyToCommentOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'reply-to-comment'

/**
 * Registers the tool to reply to a YouTube comment.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the confirmed channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerReplyToComment = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Reply to a YouTube comment',
      description:
        'Reply to one top-level comment. Use videoId as video, plus threadId and parentCommentId from the same ' +
        'list-comment-threads row. A reply cannot be the target. ' +
        'Show the video title, uploader, posting channel and the parent comment and exact reply. ' +
        'Get explicit approval before calling this tool. ' +
        'Use activeChannelId from list-connected-channels as expectedActiveChannelId. ' +
        'Check moderationStatus separately from success. If unconfirmed, check YouTube ' +
        'before trying again. Repeating this call can create a duplicate.',
      inputSchema: replyToCommentInputSchema,
      outputSchema: replyToCommentOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleReplyToComment(input, getActiveChannelClient, requestSignal),
      ),
  )
}
