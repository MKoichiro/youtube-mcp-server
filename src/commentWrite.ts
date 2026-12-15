import { z } from 'zod'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'

/** Identifiers retained on failure, before the requested channel or target has been verified. */
export interface VideoTarget {
  readonly videoId: string
  readonly expectedActiveChannelId: string
}

/** Identifiers requested for a new reply to a parent comment. */
export interface ReplyTarget extends VideoTarget {
  readonly threadId: string
  readonly parentCommentId: string
}

/** Identifiers requested for an edit or deletion of a parent or reply. */
export interface ExistingCommentTarget extends VideoTarget {
  readonly threadId: string
  readonly commentType: 'topLevel' | 'reply'
  readonly commentId: string
}

/** Keep the original text outside the identifiers that can be returned to the client. */
export type NormalizedCommentWrite =
  | { readonly operation: 'post'; readonly requestedTarget: VideoTarget; readonly text: string }
  | { readonly operation: 'reply'; readonly requestedTarget: ReplyTarget; readonly text: string }
  | {
      readonly operation: 'update'
      readonly requestedTarget: ExistingCommentTarget
      readonly text: string
    }
  | { readonly operation: 'delete'; readonly requestedTarget: ExistingCommentTarget }

/** Verified request and original authorization to retain through the final selection check. */
export interface PreparedCommentWrite {
  readonly write: NormalizedCommentWrite
  readonly channel: ActiveChannelClient
  /** Verified parent for a new or existing reply, or null for a top-level comment. */
  readonly parentCommentId: string | null
}

/**
 * Visibility of a confirmed comment write. Unknown visibility does not imply a failed write.
 *
 * @example
 * ```ts
 * moderationStatusSchema.parse('heldForReview')
 * ```
 */
export const moderationStatusSchema = z.enum([
  'published',
  'heldForReview',
  'likelySpam',
  'rejected',
  'unknown',
])

/** Visibility exposed for a successful creation or update. */
export type ModerationStatus = z.output<typeof moderationStatusSchema>
