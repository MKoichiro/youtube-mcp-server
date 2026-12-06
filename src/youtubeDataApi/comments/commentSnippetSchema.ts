import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'

/**
 * Reads a channel ID when YouTube supplies one.
 *
 * @example
 * ```ts
 * channelIdSchema.parse('UCabcdefghijklmnopqrstuv')
 * ```
 */
const channelIdSchema = z.string().regex(CHANNEL_ID_REGEX).nullish()

/**
 * Reads the shared attributes of a published parent comment or reply.
 * YouTube may omit the moderation status of a published comment.
 *
 * @example
 * ```ts
 * publishedCommentSnippetSchema.parse({ textDisplay: '', likeCount: 0, viewerRating: 'none' })
 * ```
 */
const publishedCommentSnippetSchema = z
  .object({
    moderationStatus: z.literal('published').exactOptional(),
    textDisplay: z.string().nullish(),
    textOriginal: z.string().nullish(),
    imageUrl: z.string().nullish(),
    publishedAt: z.iso.datetime({ offset: true }).nullish(),
    updatedAt: z.iso.datetime({ offset: true }).nullish(),
    likeCount: z.int().nonnegative().nullish(),
    viewerRating: z.enum(['none', 'like', 'dislike']).nullish(),
    authorDisplayName: z.string().nullish(),
    authorChannelId: z.object({ value: channelIdSchema }).nullish(),
    authorChannelUrl: z.string().nullish(),
    channelId: channelIdSchema,
  })
  .transform((snippet) => ({
    text: snippet.textDisplay ?? null,
    textOriginal: snippet.textOriginal ?? null,
    imageUrl: snippet.imageUrl ?? null,
    publishedAt: snippet.publishedAt ?? null,
    updatedAt: snippet.updatedAt ?? null,
    likeCount: snippet.likeCount ?? null,
    viewerRating: snippet.viewerRating ?? null,
    authorDisplayName: snippet.authorDisplayName ?? null,
    authorChannelId: snippet.authorChannelId?.value ?? null,
    authorChannelUrl: snippet.authorChannelUrl ?? null,
    videoChannelId: snippet.channelId ?? null,
  }))

/**
 * Discards a nonpublic comment without reading its text or author.
 *
 * @example
 * ```ts
 * excludedCommentSnippetSchema.parse({ moderationStatus: 'heldForReview' }) // null
 * ```
 */
const excludedCommentSnippetSchema = z
  .object({ moderationStatus: z.enum(['heldForReview', 'likelySpam', 'rejected']) })
  .transform(() => null)

/**
 * Selects the public attributes or the exclusion result by moderation status.
 * An unknown status or a malformed public snippet fails validation.
 *
 * @example
 * ```ts
 * commentSnippetSchema.parse({ moderationStatus: 'published', textDisplay: 'Hello' })
 * commentSnippetSchema.parse({ moderationStatus: 'rejected' }) // null
 * ```
 */
export const commentSnippetSchema = z.discriminatedUnion('moderationStatus', [
  publishedCommentSnippetSchema,
  excludedCommentSnippetSchema,
])

/**
 * Shared fields of one published parent comment or reply.
 *
 * @useDeclaredType
 */
export type PublicCommentAttributes = z.output<typeof publishedCommentSnippetSchema>
