import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'

/**
 * Public fields shared by parent comments and replies. Each key is required.
 * A null value means that the corresponding information was unavailable.
 *
 * @example
 * ```ts
 * commentRowOutputFields.text.parse('')
 * commentRowOutputFields.viewerRating.parse('none')
 * commentRowOutputFields.authorChannelId.parse(null)
 * ```
 */
export const commentRowOutputFields = {
  text: z.string().nullable().describe('Full plain-text body of the comment.'),
  textOriginal: z.string().nullable().describe('Original text when supplied by YouTube.'),
  imageUrl: z
    .string()
    .nullable()
    .describe('Temporary URL of an image or GIF attached to the comment.'),
  publishedAt: z.iso
    .datetime({ offset: true })
    .nullable()
    .describe('When the comment was published.'),
  updatedAt: z.iso
    .datetime({ offset: true })
    .nullable()
    .describe('When the comment was last updated.'),
  likeCount: z.int().nonnegative().nullable().describe('Number of likes, or null when unknown.'),
  viewerRating: z
    .enum(['none', 'like', 'dislike'])
    .nullable()
    .describe(
      'Rating by the viewing channel. The value none means no rating, and null means unknown.',
    ),
  authorDisplayName: z
    .string()
    .nullable()
    .describe('Display name supplied by YouTube for the comment author.'),
  authorChannelId: z
    .string()
    .regex(CHANNEL_ID_REGEX)
    .nullable()
    .describe('ID of the channel that wrote the comment.'),
  authorChannelUrl: z.string().nullable().describe('URL of the channel that wrote the comment.'),
  videoChannelId: z
    .string()
    .regex(CHANNEL_ID_REGEX)
    .nullable()
    .describe('ID of the channel that owns the video.'),
}
