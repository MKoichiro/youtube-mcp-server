import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handlePostComment } from './handlePostComment.ts'
import { postCommentInputSchema } from './schema/inputSchema.ts'
import { postCommentOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'post-comment'

/**
 * Registers the tool to post a YouTube comment.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the confirmed channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerPostComment = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Post a YouTube comment',
      description:
        'Post one top-level comment on a video. ' +
        'Show the video title, uploader, posting channel and the exact text. ' +
        'Get explicit approval before calling this tool. ' +
        'Use activeChannelId from list-connected-channels as expectedActiveChannelId. ' +
        'Check moderationStatus separately from success. If unconfirmed, check YouTube ' +
        'before trying again. Repeating this call can create a duplicate.',
      inputSchema: postCommentInputSchema,
      outputSchema: postCommentOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handlePostComment(input, getActiveChannelClient, requestSignal),
      ),
  )
}
