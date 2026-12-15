import type { youtube_v3 } from '@googleapis/youtube'

import type { CommentThreadTarget } from './parseCommentThreadRow.ts'

/** Resolved listing conditions. Channel listings support chronological order only. */
export type CommentThreadsPageRequest = CommentThreadTarget & {
  readonly pageSize: number
  readonly pageToken?: string
} & (
    | { readonly kind: 'video'; readonly order: 'time' | 'relevance' }
    | { readonly kind: 'channel'; readonly order: 'time' }
  )

/** Resolved parent comment, page size and optional token for one page of replies. */
export interface CommentRepliesPageRequest {
  readonly parentCommentId: string
  readonly pageSize: number
  readonly pageToken?: string
}

/** Fields read by commentSnippetSchema from a comment's own snippet. */
const COMMENT_SNIPPET_FIELDS = [
  'moderationStatus',
  'textDisplay',
  'textOriginal',
  'imageUrl',
  'publishedAt',
  'updatedAt',
  'likeCount',
  'viewerRating',
  'authorDisplayName',
  'authorChannelId/value',
  'authorChannelUrl',
  'channelId',
].join(',')

/**
 * Builds SDK parameters for one page of parent comments.
 *
 * @param request - Resolved target, order, page size from 1 to 100, and optional continuation token.
 * @returns Parameters for commentThreads.list with exactly one target filter and the fields
 * needed to identify threads, validate parent comments and continue the listing.
 */
export const createCommentThreadsListParams = (
  request: CommentThreadsPageRequest,
): youtube_v3.Params$Resource$Commentthreads$List => ({
  ...(request.kind === 'video'
    ? { videoId: request.videoId }
    : { allThreadsRelatedToChannelId: request.channelId }),
  part: ['snippet'],
  textFormat: 'plainText',
  moderationStatus: 'published',
  order: request.order,
  maxResults: request.pageSize,
  ...(request.pageToken === undefined ? {} : { pageToken: request.pageToken }),
  fields:
    'nextPageToken,items(id,snippet(videoId,channelId,totalReplyCount,' +
    `topLevelComment(id,snippet(${COMMENT_SNIPPET_FIELDS}))))`,
})

/**
 * Builds SDK parameters for one page of replies to a parent comment.
 *
 * @param request - Parent comment ID, page size from 1 to 100, and optional continuation token.
 * @returns Parameters for comments.list with the fields needed to check visibility and
 * parent membership, read the reply attributes, and continue the listing.
 */
export const createCommentRepliesListParams = (
  request: CommentRepliesPageRequest,
): youtube_v3.Params$Resource$Comments$List => ({
  parentId: request.parentCommentId,
  part: ['snippet'],
  textFormat: 'plainText',
  maxResults: request.pageSize,
  ...(request.pageToken === undefined ? {} : { pageToken: request.pageToken }),
  fields: `nextPageToken,items(id,snippet(parentId,${COMMENT_SNIPPET_FIELDS}))`,
})
