import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleDeleteComment } from './handleDeleteComment.ts'
import { deleteCommentInputSchema } from './schema/inputSchema.ts'
import { deleteCommentOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'delete-comment'

/**
 * Registers the tool to delete a YouTube comment.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the confirmed channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerDeleteComment = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Delete a YouTube comment',
      description:
        'Delete one comment or reply by the active channel. ' +
        'Show the video title, uploader, posting channel and the exact comment to delete. ' +
        'Warn that deleting a parent can hide replies by others on YouTube and in API results. ' +
        'Get explicit approval before calling this tool. ' +
        'Use activeChannelId from list-connected-channels as expectedActiveChannelId. ' +
        'For commentId use the parent ID for a top-level comment or the reply ID for a reply. ' +
        'Only the specified ID is sent for deletion. ' +
        'If unconfirmed, check YouTube before trying again.',
      inputSchema: deleteCommentInputSchema,
      outputSchema: deleteCommentOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleDeleteComment(input, getActiveChannelClient, requestSignal),
      ),
  )
}
