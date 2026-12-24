import type { McpServer } from '@modelcontextprotocol/server'

import type { ToolDependencies } from '#src/tools/createToolDependencies'
import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleListVideoSubtitles } from './handleListVideoSubtitles.ts'
import { listVideoSubtitlesInputSchema } from './schema/inputSchema.ts'
import { listVideoSubtitlesOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'list-video-subtitles'

/**
 * Registers subtitle discovery without a transcript store, API client or Google authorization.
 *
 * @param server - MCP server on which to register the tool.
 * @param trackCleanup - Registers the listing process for shutdown.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerListVideoSubtitles = (
  server: McpServer,
  trackCleanup: ToolDependencies['trackCleanup'],
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'List YouTube video subtitles',
      description:
        'List existing subtitles for one public YouTube video without downloading the text. ' +
        'Pass a video ID or supported YouTube URL in video. Each row includes language, ' +
        'subtitle type, download status and an unavailable reason when applicable. ' +
        'Includes uploader translations and original automatic captions, excluding machine translations. ' +
        'Use get-video-transcript to read one matching track.',
      inputSchema: listVideoSubtitlesInputSchema,
      outputSchema: listVideoSubtitlesOutputSchema,
      annotations: { readOnlyHint: true },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleListVideoSubtitles(input, trackCleanup, requestSignal),
      ),
  )
}
