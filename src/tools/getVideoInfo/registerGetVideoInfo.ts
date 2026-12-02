import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import type { RunTool } from '#src/tools/runTool'

import { handleGetVideoInfo } from './handleGetVideoInfo.ts'
import {
  GET_VIDEO_INFO_DEFAULTS,
  getVideoInfoInputSchema,
  MAX_VIDEO_INPUTS,
  MIN_VIDEO_INPUTS,
} from './schema/inputSchema.ts'
import { getVideoInfoOutputSchema } from './schema/structuredContentSchema.ts'

/** Tool name used for registration and logging. */
const TOOL_NAME = 'get-video-info'

/**
 * Registers the schemas and handler for `get-video-info` on an MCP server.
 *
 * @remarks
 * The SDK validates the request shape. {@link handleGetVideoInfo} validates individual references and fetches videos.
 * The shared runner tracks execution and handles logging, cancellation, and conversion to an MCP
 * response.
 *
 * @param server - MCP instance on which to register the tool.
 * @param youtubeClient - Shared API-key client passed to each invocation.
 * @param runTool - Runner shared by tools on this server.
 * @returns No value.
 * @throws The SDK throws if the tool name is already registered.
 */
export const registerGetVideoInfo = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
    {
      title: 'Get YouTube video information',
      description:
        'Get metadata for public YouTube videos from 11-character IDs or supported ' +
        'watch, Shorts, live, embed, legacy /v/, or youtu.be URLs. ' +
        `Accepts ${MIN_VIDEO_INPUTS} to ${MAX_VIDEO_INPUTS} inputs and returns one result per input in the same order. ` +
        'An input that failed has an error, and a video that YouTube did not return has a null result. ' +
        `Descriptions are limited to ${GET_VIDEO_INFO_DEFAULTS.DEFAULT_DESCRIPTION_MAX_CHARS} characters by default. ` +
        'description and descriptionTruncated are returned together, and descriptionTruncated ' +
        'is true only when the text was shortened. ' +
        'To read the rest, request that video again with descriptionMaxChars set to -1.',
      inputSchema: getVideoInfoInputSchema,
      outputSchema: getVideoInfoOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    (input, ctx) =>
      runTool(TOOL_NAME, getToolRequestSignal(ctx), (requestSignal) =>
        handleGetVideoInfo(input, youtubeClient, requestSignal),
      ),
  )
}
