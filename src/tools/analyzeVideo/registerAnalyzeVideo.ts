import type { McpServer } from '@modelcontextprotocol/server'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { type AnalyzeVideoDependencies, handleAnalyzeVideo } from './handleAnalyzeVideo.ts'
import { analyzeVideoInputSchema } from './schema/inputSchema.ts'
import { analyzeVideoOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'analyze-video'

/**
 * Registers the Gemini video analysis tool on an MCP server.
 *
 * @remarks
 * The SDK validates the input and the shared runner passes cancellation to {@link handleAnalyzeVideo}.
 * Registering and listing the tool send no request to YouTube or Gemini.
 *
 * @param server - MCP server on which to register the tool.
 * @param dependencies - Shared YouTube client and the analyzer created at startup, or null analysis
 * when no Gemini API key is configured.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerAnalyzeVideo = (
  server: McpServer,
  dependencies: AnalyzeVideoDependencies,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Analyze YouTube video with Gemini',
      description:
        'Answer a question about what is shown or heard in one public YouTube video by sending ' +
        'part of it to Gemini. ' +
        'Use get-video-info for metadata and get-video-transcript for subtitles when they can ' +
        'answer the question. ' +
        "Gemini costs are billed to the user's Gemini account and may apply even when a call " +
        'times out or is canceled. ' +
        'With Gemini 3 and 4 models, low and medium mediaResolution use the same number of ' +
        'tokens per frame. ' +
        'One call analyzes a limited span. To continue past analyzedRange.endSeconds when it is ' +
        'before videoDurationSeconds, call again with the same arguments and startSeconds set to ' +
        'that value. ' +
        'For scene times, use startSeconds and endSeconds in evidence, not times written in answer.',
      inputSchema: analyzeVideoInputSchema,
      outputSchema: analyzeVideoOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleAnalyzeVideo(input, dependencies, requestSignal),
      ),
  )
}
