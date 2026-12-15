import { z } from 'zod'

/**
 * A channel ID from the authorization store, independent of title availability.
 *
 * @example
 * ```json
 * "UCabcdefghijklmnopqrstuv"
 * ```
 */
const channelIdSchema = z.string().regex(/^\S+$/u)

/**
 * Lists the final registrations and selection. Only failed title lookups include an error.
 *
 * @example
 * ```json
 * { "activeChannelId": null, "channels": [] }
 * ```
 *
 * @example
 * ```json
 * {
 *   "activeChannelId": "UCabcdefghijklmnopqrstuv",
 *   "channels": [{ "channelId": "UCabcdefghijklmnopqrstuv", "channelTitle": "Study" }]
 * }
 * ```
 *
 * @example
 * ```json
 * {
 *   "activeChannelId": "UCabcdefghijklmnopqrstuv",
 *   "channels": [{ "channelId": "UCabcdefghijklmnopqrstuv", "channelTitle": null }],
 *   "error": { "code": 3006, "message": "Invalid YouTube API response." }
 * }
 * ```
 */
export const listConnectedChannelsOutputSchema = z
  .strictObject({
    activeChannelId: channelIdSchema
      .nullable()
      .describe('Selected channel ID at the final check, or null when no channel is registered.'),
    channels: z
      .array(
        z.strictObject({
          channelId: channelIdSchema.describe('Registered YouTube channel ID.'),
          channelTitle: z
            .string()
            .regex(/\S/u)
            .nullable()
            .describe('Public channel title returned by this lookup, or null when unavailable.'),
        }),
      )
      .describe('All registered channels in registration order.'),
    error: z
      .strictObject({ code: z.int(), message: z.string() })
      .describe('First title lookup failure. Omitted on success, including missing titles.')
      .exactOptional(),
  })
  .refine(
    ({ channels }) => new Set(channels.map(({ channelId }) => channelId)).size === channels.length,
    { path: ['channels'], error: 'Each channel ID must occur only once.' },
  )
  .refine(
    ({ activeChannelId, channels }) =>
      activeChannelId === null
        ? channels.length === 0
        : channels.some(({ channelId }) => channelId === activeChannelId),
    { path: ['activeChannelId'], error: 'A nonempty list must identify its selected channel.' },
  )
  .refine(({ channels, error }) => channels.length > 0 || error === undefined, {
    path: ['error'],
    error: 'An empty registration list always succeeds.',
  })

/**
 * The channel list returned on success or attached to a title lookup failure.
 *
 * @useDeclaredType
 */
export type ListConnectedChannelsResult = z.output<typeof listConnectedChannelsOutputSchema>
