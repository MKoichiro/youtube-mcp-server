import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'
import { VIDEO_ID_REGEX } from '#src/videoId'

import { commentSnippetSchema, type PublicCommentAttributes } from './commentSnippetSchema.ts'

/** Resolved target of a commentThreads.list request. */
export type CommentThreadTarget =
  | { readonly kind: 'video'; readonly videoId: string }
  | { readonly kind: 'channel'; readonly channelId: string }

/** Published parent comment with its thread ID and the parent ID used to request replies. */
export interface PublicCommentThread extends PublicCommentAttributes {
  readonly threadId: string
  readonly parentCommentId: string
  readonly videoId: string
  readonly totalReplyCount: number | null
}

/**
 * Reads the parent comment before checking fields needed only for a published row.
 *
 * @example
 * ```ts
 * threadCommentSchema.parse({ snippet: { topLevelComment: { snippet: { textDisplay: 'Hello' } } } })
 * ```
 */
const threadCommentSchema = z.object({
  snippet: z.object({ topLevelComment: z.object({ snippet: commentSnippetSchema }) }),
})

/**
 * Reads the thread and parent IDs, video, owner and reply count from a published thread.
 *
 * @example
 * ```ts
 * publishedThreadFieldsSchema.parse({
 *   id: 'thread-2',
 *   snippet: { topLevelComment: { id: 'parent-1' }, videoId: 'abcdefghijk', totalReplyCount: 0 },
 * })
 * ```
 */
const publishedThreadFieldsSchema = z.object({
  id: z.string().regex(/^\S+$/u),
  snippet: z.object({
    topLevelComment: z.object({ id: z.string().regex(/^\S+$/u) }),
    videoId: z.string().regex(VIDEO_ID_REGEX),
    channelId: z.string().regex(CHANNEL_ID_REGEX).nullish(),
    totalReplyCount: z.int().nonnegative().nullish(),
  }),
})

/**
 * Reads one item returned by commentThreads.list for a specific video or channel.
 *
 * @param item - Unvalidated thread from the response.
 * @param target - Video or channel used to request the page.
 * @param index - Zero-based index in the response items array, used in validation details.
 * @returns The published parent with both IDs, null for an excluded row, or error 3006 for
 * a malformed row, conflicting owners, or a mismatch with the request target.
 */
export const parseCommentThreadRow = (
  item: unknown,
  target: CommentThreadTarget,
  index: number,
): Result<PublicCommentThread | null> => {
  const comment = threadCommentSchema.safeParse(item)
  if (!comment.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(comment.error, ['items', index]) },
    })
  }
  const attributes = comment.data.snippet.topLevelComment.snippet
  if (attributes === null) {
    return success(null)
  }

  const fields = publishedThreadFieldsSchema.safeParse(item)
  if (!fields.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(fields.error, ['items', index]) },
    })
  }
  const { topLevelComment, videoId, channelId, totalReplyCount } = fields.data.snippet
  if (
    attributes.videoChannelId !== null &&
    channelId != null &&
    attributes.videoChannelId !== channelId
  ) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }

  const videoChannelId = attributes.videoChannelId ?? channelId ?? null
  if (
    (target.kind === 'video' && target.videoId !== videoId) ||
    (target.kind === 'channel' && videoChannelId !== null && target.channelId !== videoChannelId)
  ) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  return success({
    ...attributes,
    threadId: fields.data.id,
    parentCommentId: topLevelComment.id,
    videoId,
    videoChannelId,
    totalReplyCount: totalReplyCount ?? null,
  })
}
