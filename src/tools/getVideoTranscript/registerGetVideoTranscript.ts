import type { McpServer } from '@modelcontextprotocol/server'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import {
  type GetVideoTranscriptDependencies,
  handleGetVideoTranscript,
} from './handleGetVideoTranscript.ts'
import { getVideoTranscriptInputSchema } from './schema/inputSchema.ts'
import type { NoMatchingSubtitles } from './schema/noMatchingSubtitlesSchema.ts'
import { getVideoTranscriptOutputSchema } from './schema/structuredContentSchema.ts'
import type { TranscriptPage } from './transcriptPage.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'get-video-transcript'

/**
 * Registers the paginated subtitle tool on an MCP server.
 *
 * @remarks
 * The SDK validates the input and the shared runner passes cancellation to {@link handleGetVideoTranscript}.
 *
 * @param server - MCP server on which to register the tool.
 * @param dependencies - Shared YouTube client, transcript store, and cleanup tracker.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerGetVideoTranscript = (
  server: McpServer,
  dependencies: GetVideoTranscriptDependencies,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Get YouTube video transcript',
      description:
        'Get existing timestamped subtitles for one public YouTube video. ' +
        'For the first page, pass a video ID or supported YouTube URL in video. ' +
        'Optionally pass languages as a nonempty array of language tags in preference order. ' +
        'Use subtitleType to restrict all choices to manual (uploader) or automatic (original captions). ' +
        'Language order takes priority. Within each preference, manual subtitles win if both types qualify. ' +
        'Without languages, choose the type first, preferring manual, then favor the default audio language. ' +
        'Automatic translations are excluded. Error 3119 includes all tracks when none are eligible for download. ' +
        'For each following page, pass only the previous nextCursor value in cursor. ' +
        'A null nextCursor marks the last page.',
      inputSchema: getVideoTranscriptInputSchema,
      outputSchema: getVideoTranscriptOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool<TranscriptPage | NoMatchingSubtitles>(
        TOOL_NAME,
        getToolRequestSignal(ctx),
        (requestSignal) => handleGetVideoTranscript(input, dependencies, requestSignal),
      ),
  )
}
