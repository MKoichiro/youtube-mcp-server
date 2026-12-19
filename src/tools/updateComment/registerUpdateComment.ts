import type { McpServer } from '@modelcontextprotocol/server'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleUpdateComment } from './handleUpdateComment.ts'
import { updateCommentInputSchema } from './schema/inputSchema.ts'
import { updateCommentOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'update-comment'

/**
 * Registers the tool to edit a YouTube comment.
 *
 * @param server - MCP server on which to register the tool.
 * @param getActiveChannelClient - Resolves write access for the confirmed channel at call time.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerUpdateComment = (
  server: McpServer,
  getActiveChannelClient: GetActiveChannelClient,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Edit a YouTube comment',
      description:
        'Replace the full text of one comment or reply by the active channel. ' +
        'Show the video title, uploader, posting channel and the current and replacement text. ' +
        'Get explicit approval before calling this tool. ' +
        'Use activeChannelId from list-connected-channels as expectedActiveChannelId. ' +
        'For commentId use the parent ID for a top-level comment or the reply ID for a reply. ' +
        'This can overwrite edits made elsewhere. If unconfirmed, check YouTube before trying again.',
      inputSchema: updateCommentInputSchema,
      outputSchema: updateCommentOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleUpdateComment(input, getActiveChannelClient, requestSignal),
      ),
  )
}
