import { type Result, success } from '#src/result/index'
import { DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS } from '#src/tools/channelDescription/descriptionMaxChars'

import {
  DEFAULT_SUBSCRIPTION_PAGE_SIZE,
  type ListMySubscriptionsInput,
} from './schema/inputSchema.ts'
import {
  decodeSubscriptionCursor,
  type SubscriptionCursorPayload,
} from './subscriptionCursorCodec.ts'

/** Effective listing settings. The previous channel and page token occur only on continuations. */
export interface ResolvedSubscriptionPage {
  readonly order: SubscriptionCursorPayload['order']
  readonly pageSize: number
  readonly descriptionMaxChars: number
  readonly cursorChannelId?: string
  readonly pageToken?: string
}

/**
 * Applies first-page defaults or restores all original settings locally.
 *
 * @param input - Validated first-page arguments or the previous cursor alone.
 * @returns The settings for one page and any identity to verify, or error 2017 for an invalid cursor.
 */
export const resolveSubscriptionPageRequest = (
  input: ListMySubscriptionsInput,
): Result<ResolvedSubscriptionPage> => {
  if (input.cursor === undefined) {
    return success({
      order: input.order ?? 'relevance',
      pageSize: input.pageSize ?? DEFAULT_SUBSCRIPTION_PAGE_SIZE,
      descriptionMaxChars: input.descriptionMaxChars ?? DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS,
    })
  }
  const cursor = decodeSubscriptionCursor(input.cursor)
  if (!cursor.ok) {
    return cursor
  }
  const { channelId, order, pageSize, descriptionMaxChars, pageToken } = cursor.data
  return success({ cursorChannelId: channelId, order, pageSize, descriptionMaxChars, pageToken })
}
