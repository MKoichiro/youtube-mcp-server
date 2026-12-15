import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  commentLookupIdSchema,
  commentLookupSnippetSchema,
  parseCommentLookup,
} from './parseCommentLookup.ts'

/** Comment fields used to verify reply membership, ownership and attachments. */
export interface CommentById {
  readonly commentId: string
  readonly parentId: string | null
  readonly authorChannelId: string | null
  readonly imageUrl: string | null
}

/**
 * Preserves a missing parent as an unverified relationship for the tool to check.
 *
 * @example
 * ```ts
 * commentByIdSchema.parse({ id: 'reply-2', snippet: { parentId: 'parent-1' } })
 * ```
 */
const commentByIdSchema = z.object({
  id: commentLookupIdSchema,
  snippet: commentLookupSnippetSchema.extend({ parentId: commentLookupIdSchema.nullish() }),
})

/**
 * Looks up a comment by its own ID before an operation on a reply.
 *
 * @param commentId - Single validated ID of the requested reply.
 * @param youtubeClient - OAuth client used for the containing thread lookup.
 * @param signal - Cancels the lookup and response-body read.
 * @returns A promise resolving to the matching comment or a retrieval or validation failure.
 * Missing parent, author or attachment values are returned as null.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchCommentById = async (
  commentId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<CommentById>> => {
  signal.throwIfAborted()
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.comments.list(
        {
          id: [commentId],
          part: ['snippet'],
          fields: 'items(id,snippet(parentId,authorChannelId/value,imageUrl))',
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'comments.list', authMethod: 'oauth', hasPageToken: false, target: 'reply' },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  const comment = parseCommentLookup(response.data, commentId, 'reply', commentByIdSchema)
  if (!comment.ok) {
    return comment
  }
  const { parentId, authorChannelId, imageUrl } = comment.data.snippet
  return success({
    commentId: comment.data.id,
    parentId: parentId ?? null,
    authorChannelId: authorChannelId?.value ?? null,
    imageUrl: imageUrl ?? null,
  })
}
