import { expect } from 'vitest'

/**
 * Check both subtitle definitions as advertised by the negotiated MCP protocol.
 *
 * @param tools - All definitions returned by tools/list.
 * @returns No value. Fails when input, output or permissions differ.
 */
export const expectSubtitleTools = (tools: readonly { name: string }[]): void => {
  const annotations = { readOnlyHint: true }
  const video = { type: 'string' }
  expect(tools.find((tool) => tool.name === 'list-video-subtitles')).toMatchObject({
    title: 'List YouTube video subtitles',
    annotations,
    inputSchema: {
      type: 'object',
      required: ['video'],
      properties: { video },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      required: ['videoId', 'subtitles'],
      properties: { subtitles: { type: 'array' } },
    },
  })
  expect(tools.find((tool) => tool.name === 'get-video-transcript')).toMatchObject({
    title: 'Get YouTube video transcript',
    annotations,
    inputSchema: {
      type: 'object',
      properties: {
        video,
        languages: { type: 'array', minItems: 1, items: { type: 'string' } },
        subtitleType: { enum: ['manual', 'automatic'] },
        cursor: { type: 'string' },
      },
      if: { required: ['cursor'] },
      then: { maxProperties: 1 },
      else: { required: ['video'] },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      anyOf: [
        { required: ['videoId', 'language', 'subtitleType', 'segments', 'nextCursor'] },
        {
          required: ['videoId', 'error', 'subtitles'],
          properties: {
            error: { properties: { code: { const: 3119 } } },
            subtitles: { minItems: 1 },
          },
        },
      ],
    },
  })
}
