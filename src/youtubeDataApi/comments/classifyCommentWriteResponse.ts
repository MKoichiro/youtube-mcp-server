import { z } from 'zod'

import {
  type ModerationStatus,
  moderationStatusSchema,
  type NormalizedCommentWrite,
  type PreparedCommentWrite,
} from '#src/commentWrite'
import { AppError, ERROR_NAMES as EN, type ErrorParams } from '#src/errors/index'
import { mapYoutubeApiError } from '#src/youtubeDataApi/mapYoutubeApiError'
import type { YoutubeApiTransportResult } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import { commentLookupIdSchema } from './parseCommentLookup.ts'

/**
 * Only read fields used to verify the target, text and visibility. A missing original
 * or an unknown moderation value does not invalidate a newly created comment.
 *
 * @example
 * ```ts
 * writeSnippetSchema.parse({ parentId: 'parent-1', textOriginal: 'Hello' })
 * ```
 */
const writeSnippetSchema = z
  .object({
    videoId: z.unknown().optional(),
    parentId: z.unknown().optional(),
    authorChannelId: z.object({ value: z.unknown().optional() }).nullish(),
    textOriginal: z.unknown().optional(),
    // Omission inside a valid snippet means published. Explicit null and unknown values do not.
    moderationStatus: moderationStatusSchema.catch('unknown').optional(),
  })
  .nullish()

/**
 * Reads a comment ID before interpreting the optional attributes of the comment.
 *
 * @example
 * ```ts
 * writtenCommentSchema.parse({ id: 'reply-1', snippet: { parentId: 'parent-1' } })
 * ```
 */
const writtenCommentSchema = z.object({
  id: commentLookupIdSchema,
  snippet: z.unknown().optional(),
})

/**
 * Requires both identifiers and the video destination for a new parent comment.
 *
 * @example
 * ```ts
 * writtenThreadSchema.parse({
 *   id: 'thread-2', snippet: { videoId: '01234567890', topLevelComment: { id: 'parent-1' } },
 * })
 * ```
 */
const writtenThreadSchema = z.object({
  id: commentLookupIdSchema,
  snippet: z.object({ videoId: commentLookupIdSchema, topLevelComment: writtenCommentSchema }),
})

/** Confirmed changes and safe failure details from one dispatched write. */
export type CommentWriteResponse =
  | {
      readonly status: 'posted' | 'replied'
      readonly threadId: string
      readonly commentId: string
      readonly authorChannelId: string | null
      readonly moderationStatus: ModerationStatus
      readonly textMatches: boolean | null
      readonly returnedText: string | null
    }
  | {
      readonly status: 'updated'
      readonly moderationStatus: ModerationStatus
      readonly returnedText: null
    }
  | { readonly status: 'deleted' }
  | { readonly status: 'failed'; readonly error: AppError }
  | {
      readonly status: 'unconfirmed'
      readonly error: AppError
      readonly returnedText: string | null
    }

/**
 * Keep public diagnostics independent of potentially sensitive response bodies and exceptions.
 *
 * @param operation - Write that may already have taken effect.
 * @param reason - Fixed explanation for the missing confirmation.
 * @param returnedText - Different original text from a verified edit target, otherwise null.
 * @returns An unconfirmed result without any unverified identifiers or raw error cause.
 */
const unconfirmed = (
  operation: NormalizedCommentWrite['operation'],
  reason: ErrorParams['COMMENT_WRITE_UNCONFIRMED']['reason'],
  returnedText: string | null = null,
): CommentWriteResponse => ({
  status: 'unconfirmed',
  error: new AppError(EN.COMMENT_WRITE_UNCONFIRMED, { params: { operation, reason } }),
  returnedText,
})

/**
 * @param write - Operation and original text sent to YouTube.
 * @param parentCommentId - Verified parent for a reply, or null for a parent comment.
 * @param body - Parsed 2xx response from an insert or update.
 * @returns The confirmed write or an explanation of why its effect could not be established.
 * No text is returned until all available target and author information has been checked.
 */
const classifyWrittenComment = (
  write: Exclude<NormalizedCommentWrite, { operation: 'delete' }>,
  parentCommentId: string | null,
  body: unknown,
): CommentWriteResponse => {
  const { operation, requestedTarget } = write
  let threadId: string
  let comment: z.output<typeof writtenCommentSchema>
  if (write.operation === 'post') {
    const parsed = writtenThreadSchema.safeParse(body)
    if (!parsed.success) {
      return unconfirmed(operation, 'missing identifier')
    }
    if (parsed.data.snippet.videoId !== requestedTarget.videoId) {
      return unconfirmed(operation, 'target mismatch')
    }
    threadId = parsed.data.id
    comment = parsed.data.snippet.topLevelComment
  } else {
    const parsed = writtenCommentSchema.safeParse(body)
    if (!parsed.success) {
      return unconfirmed(operation, 'missing identifier')
    }
    threadId = write.requestedTarget.threadId
    comment = parsed.data
  }

  const { id } = comment
  const attributes = writeSnippetSchema.safeParse(comment.snippet)
  if (!attributes.success) {
    return unconfirmed(operation, 'unexpected response')
  }
  const snippet = attributes.data
  const author = snippet?.authorChannelId?.value ?? null
  if (
    (author !== null && author !== requestedTarget.expectedActiveChannelId) ||
    (snippet?.videoId != null && snippet.videoId !== requestedTarget.videoId) ||
    (snippet?.parentId != null && snippet.parentId !== parentCommentId) ||
    id === parentCommentId
  ) {
    return unconfirmed(operation, 'target mismatch')
  }
  const moderationStatus = snippet ? (snippet.moderationStatus ?? 'published') : 'unknown'
  const original = snippet?.textOriginal
  if (write.operation === 'update') {
    if (id !== write.requestedTarget.commentId) {
      return unconfirmed(operation, 'target mismatch')
    }
    if (typeof original !== 'string') {
      return unconfirmed(operation, 'missing original text')
    }
    if (original !== write.text) {
      return unconfirmed(operation, 'different original text', original)
    }
    return { status: 'updated', moderationStatus, returnedText: null }
  }
  if (write.operation === 'reply' && snippet?.parentId == null) {
    return unconfirmed(operation, 'missing identifier')
  }
  const textMatches = typeof original === 'string' ? original === write.text : null
  return {
    status: write.operation === 'post' ? 'posted' : 'replied',
    threadId,
    commentId: id,
    authorChannelId: author,
    moderationStatus,
    textMatches,
    returnedText: typeof original === 'string' && original !== write.text ? original : null,
  }
}

/**
 * @param write - Verified operation identifying the API method and any existing target.
 * @param status - HTTP rejection status, excluding 408.
 * @param body - Parsed error response, or undefined when the body could not be read.
 * @returns A public error classified using only the method, status and known reasons.
 */
const rejectionError = (write: NormalizedCommentWrite, status: number, body: unknown): AppError => {
  const context = { authMethod: 'oauth', hasPageToken: false } as const
  if (write.operation === 'post' || write.operation === 'reply') {
    return mapYoutubeApiError(status, body, {
      ...context,
      method: write.operation === 'post' ? 'commentThreads.insert' : 'comments.insert',
    })
  }
  return mapYoutubeApiError(status, body, {
    ...context,
    method: write.operation === 'update' ? 'comments.update' : 'comments.delete',
    target: write.requestedTarget.commentType === 'reply' ? 'reply' : 'parent comment',
  })
}

/**
 * Classifies a single dispatched write without a follow-up lookup or a retry.
 *
 * @param prepared - Verified operation and parent relationship, excluding credentials.
 * @param response - Transport observations from the one write attempt.
 * @returns A confirmed change, an explicit HTTP rejection, or an unconfirmed effect.
 */
export const classifyCommentWriteResponse = (
  prepared: Pick<PreparedCommentWrite, 'write' | 'parentCommentId'>,
  response: YoutubeApiTransportResult,
): CommentWriteResponse => {
  const { write, parentCommentId } = prepared
  const { operation } = write
  if (response.kind === 'requestError') {
    return unconfirmed(operation, response.timedOut ? 'deadline exceeded' : 'connection lost')
  }
  const { status } = response
  if (status >= 400 && status < 500 && status !== 408) {
    const body = response.kind === 'response' ? response.body : undefined
    return { status: 'failed', error: rejectionError(write, status, body) }
  }
  // A received 204 is sufficient evidence for deletion, even if the body deadline elapsed.
  if (operation === 'delete' && status === 204) {
    return { status: 'deleted' }
  }
  if (status === 408 || (response.kind === 'bodyError' && response.timedOut)) {
    return unconfirmed(operation, 'deadline exceeded')
  }
  if (status >= 500 && status < 600) {
    return unconfirmed(operation, 'upstream failure')
  }
  if (
    status < 200 ||
    status >= 300 ||
    response.kind === 'noContent' ||
    write.operation === 'delete'
  ) {
    return unconfirmed(operation, 'unexpected response')
  }
  if (response.kind === 'bodyError') {
    return unconfirmed(operation, 'unreadable response')
  }
  return classifyWrittenComment(write, parentCommentId, response.body)
}
