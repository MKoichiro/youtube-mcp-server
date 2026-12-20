import { expect } from 'vitest'

/**
 * Check the channel tools advertised by an MCP server independently of its transport.
 *
 * @param tools - Definitions from tools/list, including unrelated tools.
 * @returns No value. Fails if a schema or read-only annotation differs.
 */
export const expectChannelTools = (tools: readonly { name: string }[]): void => {
  const channels = { type: 'array', minItems: 1, maxItems: 50, items: { type: 'string' } }
  const descriptionMaxChars = { type: 'integer', minimum: -1 }
  const details = { descriptionMaxChars, includeLocalizations: { type: 'boolean' } }
  const read = { readOnlyHint: true }
  expect(tools.find((tool) => tool.name === 'get-channel-info')).toMatchObject({
    annotations: read,
    inputSchema: {
      required: ['channels'],
      properties: { channels, ...details },
      additionalProperties: false,
    },
    outputSchema: {
      required: ['results'],
      properties: { results: { type: 'array', maxItems: 50 } },
    },
  })
  expect(tools.find((tool) => tool.name === 'get-my-channel-info')).toMatchObject({
    annotations: read,
    inputSchema: { properties: details, additionalProperties: false },
    outputSchema: {
      properties: {
        ownerOnly: {
          required: ['longUploadsStatus', 'selfDeclaredMadeForKids', 'likedVideosPlaylistId'],
        },
      },
    },
  })
  expect(tools.find((tool) => tool.name === 'list-my-subscriptions')).toMatchObject({
    annotations: read,
    inputSchema: {
      properties: {
        order: { enum: ['relevance', 'alphabetical', 'activity'] },
        pageSize: { minimum: 1, maximum: 50 },
        descriptionMaxChars,
        cursor: { type: 'string' },
      },
      if: { required: ['cursor'] },
      then: { maxProperties: 1 },
      additionalProperties: false,
    },
    outputSchema: {
      required: [
        'activeChannelId',
        'subscriber',
        'subscriptions',
        'pageInfo',
        'exceedsListingLimit',
        'nextCursor',
      ],
    },
  })
  expect(tools.find((tool) => tool.name === 'check-my-subscriptions')).toMatchObject({
    annotations: read,
    inputSchema: {
      required: ['channels'],
      properties: { channels, descriptionMaxChars },
      additionalProperties: false,
    },
    outputSchema: {
      required: ['activeChannelId', 'subscriber', 'results'],
      properties: { results: { type: 'array', maxItems: 50 } },
    },
  })
}
