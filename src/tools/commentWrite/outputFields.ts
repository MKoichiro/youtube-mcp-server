import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { moderationStatusSchema } from '#src/commentWrite'
import { errorConfigs } from '#src/errors/errorConfigs'
import { VIDEO_ID_REGEX } from '#src/videoId'

import {
  commentTargetInputFields,
  commentWriteInputFields,
  singleCommentIdSchema,
} from './inputFields.ts'

/**
 * Identifiers supplied by the client after normalizing the video reference.
 * These do not assert that the channel or target was verified.
 *
 * @example
 * ```json
 * { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901" }
 * ```
 */
export const requestedVideoSchema = z.strictObject({
  videoId: z.string().regex(VIDEO_ID_REGEX),
  expectedActiveChannelId: commentWriteInputFields.expectedActiveChannelId,
})

/**
 * Only the requested identifiers survive an unsuccessful edit or deletion.
 *
 * @example
 * ```json
 * { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901", "threadId": "thread-2", "commentType": "reply", "commentId": "reply-1" }
 * ```
 */
export const requestedCommentSchema = requestedVideoSchema.extend(commentTargetInputFields)

/**
 * Confirmed identifiers common to successful writes. An edit or deletion requires a known author.
 *
 * @example
 * ```json
 * { "videoId": "01234567890", "threadId": "thread-2", "commentId": "parent-1", "authorChannelId": "UC0123456789012345678901", "error": null }
 * ```
 */
export const confirmedCommentFields = {
  videoId: requestedVideoSchema.shape.videoId,
  threadId: singleCommentIdSchema,
  commentId: singleCommentIdSchema,
  authorChannelId: z.string().regex(CHANNEL_ID_REGEX),
  error: z.null(),
}

/**
 * The creation response can omit the author. Never substitute the requested channel.
 *
 * @example
 * ```json
 * { "videoId": "01234567890", "threadId": "thread-2", "commentId": "reply-1", "authorChannelId": null, "moderationStatus": "unknown", "error": null }
 * ```
 */
export const createdCommentFields = {
  ...confirmedCommentFields,
  authorChannelId: confirmedCommentFields.authorChannelId.nullable(),
  moderationStatus: moderationStatusSchema,
}

/**
 * A reply must identify its parent. A top-level comment has no parent.
 *
 * @example
 * ```json
 * { "commentType": "topLevel", "parentCommentId": null }
 * ```
 *
 * @example
 * ```json
 * { "commentType": "reply", "parentCommentId": "parent-1" }
 * ```
 */
export const commentPositionFields = {
  topLevel: { commentType: z.literal('topLevel'), parentCommentId: z.null() },
  reply: { commentType: z.literal('reply'), parentCommentId: singleCommentIdSchema },
}

const unconfirmedCode = errorConfigs.COMMENT_WRITE_UNCONFIRMED.code
const rejectedCode = errorConfigs.COMMENT_WRITE_REJECTED.code

/**
 * Public error fields for each stage. An HTTP rejection can also carry a shared API error.
 * The pre-dispatch check and JSON Schema both exclude the two write-only codes.
 *
 * @example
 * ```json
 * { "status": "notExecuted", "error": { "code": 3210, "message": "The channel changed." } }
 * ```
 *
 * @example
 * ```json
 * { "status": "failed", "error": { "code": 3607, "message": "YouTube rejected the comment." } }
 * ```
 *
 * @example
 * ```json
 * { "status": "unconfirmed", "error": { "code": 3606, "message": "Check YouTube before trying again." } }
 * ```
 */
export const commentFailureFields = {
  notExecuted: {
    status: z.literal('notExecuted'),
    error: z.strictObject({
      code: z
        .int()
        .refine((code) => code !== unconfirmedCode && code !== rejectedCode)
        .meta({ not: { enum: [unconfirmedCode, rejectedCode] } }),
      message: z.string(),
    }),
  },
  failed: {
    status: z.literal('failed'),
    error: z.strictObject({
      code: z.literal([
        errorConfigs.YOUTUBE_HTTP_ERROR.code,
        errorConfigs.YOUTUBE_QUOTA_EXCEEDED.code,
        errorConfigs.YOUTUBE_PERMISSION_ERROR.code,
        errorConfigs.YOUTUBE_RATE_LIMITED.code,
        errorConfigs.YOUTUBE_COMMENTS_DISABLED.code,
        errorConfigs.YOUTUBE_COMMENT_TARGET_UNAVAILABLE.code,
        rejectedCode,
      ]),
      message: z.string(),
    }),
  },
  unconfirmed: {
    status: z.literal('unconfirmed'),
    error: z.strictObject({ code: z.literal(unconfirmedCode), message: z.string() }),
  },
}
