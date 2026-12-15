import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { type Result, success } from '#src/result/index'
import { VIDEO_ID_REGEX } from '#src/videoId'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  commentLookupIdSchema,
  commentLookupSnippetSchema,
  parseCommentLookup,
} from './parseCommentLookup.ts'

/** Thread and parent fields used to validate a reply or a change to an existing comment. */
export interface CommentThreadById {
  readonly threadId: string
  readonly videoId: string
  readonly parentCommentId: string
  readonly canReply: boolean | null
  /** Author of the parent comment, independent of the video owner. */
  readonly authorChannelId: string | null
  /** Attachment on the parent comment only. */
  readonly imageUrl: string | null
}

/**
 * Reads the thread and its parent without relying on embedded reply excerpts.
 *
 * @example
 * ```ts
 * threadByIdSchema.parse({
 *   id: 'thread-2',
 *   snippet: { videoId: 'abcdefghijk', topLevelComment: { id: 'parent-1', snippet: {} } },
 * })
 * ```
 */
const threadByIdSchema = z.object({
  id: commentLookupIdSchema,
  snippet: z.object({
    videoId: z.string().regex(VIDEO_ID_REGEX),
    canReply: z.boolean().nullish(),
    topLevelComment: z.object({ id: commentLookupIdSchema, snippet: commentLookupSnippetSchema }),
  }),
})

/**
 * Looks up one thread with the selected channel's write authorization.
 *
 * @param threadId - Single validated thread ID from the request.
 * @param youtubeClient - OAuth client obtained for the expected posting channel.
 * @param signal - Cancels the lookup and response-body read.
 * @returns A promise resolving to the matching thread and its parent, or a retrieval or validation
 * failure. Missing reply permission, author or attachment values are returned as null.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchCommentThreadById = async (
  threadId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<CommentThreadById>> => {
  signal.throwIfAborted()
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.commentThreads.list(
        {
          id: [threadId],
          part: ['snippet'],
          fields:
            'items(id,snippet(videoId,canReply,topLevelComment(id,snippet(authorChannelId/value,imageUrl))))',
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    {
      method: 'commentThreads.list',
      authMethod: 'oauth',
      hasPageToken: false,
      target: 'comment thread',
    },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  const thread = parseCommentLookup(response.data, threadId, 'comment thread', threadByIdSchema)
  if (!thread.ok) {
    return thread
  }
  const { videoId, canReply, topLevelComment } = thread.data.snippet
  return success({
    threadId: thread.data.id,
    videoId,
    parentCommentId: topLevelComment.id,
    canReply: canReply ?? null,
    authorChannelId: topLevelComment.snippet.authorChannelId?.value ?? null,
    imageUrl: topLevelComment.snippet.imageUrl ?? null,
  })
}
