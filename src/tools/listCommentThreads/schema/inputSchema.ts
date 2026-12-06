import { z } from 'zod'

import { commentPaginationInputFields } from '#src/tools/commentPagination/inputFields'

/** First page of parent comments for one video or channel, or its continuation. */
export type ListCommentThreadsInput =
  | {
      readonly video: string
      readonly order?: 'time' | 'relevance'
      readonly pageSize?: number
      readonly channel?: never
      readonly cursor?: never
    }
  | {
      readonly channel: string
      readonly order?: 'time'
      readonly pageSize?: number
      readonly video?: never
      readonly cursor?: never
    }
  | {
      readonly cursor: string
      readonly video?: never
      readonly channel?: never
      readonly order?: never
      readonly pageSize?: never
    }

/**
 * Accepts one video or channel for the first page, or a cursor alone to continue.
 *
 * @example
 * ```ts
 * listCommentThreadsInputSchema.parse({ video: '01234567890', order: 'relevance' })
 * listCommentThreadsInputSchema.parse({ channel: '@YouTubeCreators', pageSize: 10 })
 * listCommentThreadsInputSchema.parse({ cursor: 'previous-page' })
 * ```
 */
export const listCommentThreadsInputSchema = z
  .strictObject({
    video: z.string().describe('A YouTube video ID or supported video URL.').exactOptional(),
    channel: z.string().describe('A YouTube channel ID, channel URL, or @handle.').exactOptional(),
    order: z
      .enum(['time', 'relevance'])
      .describe('First page only. Defaults to time. Only video listings support relevance.')
      .exactOptional(),
    ...commentPaginationInputFields,
  })
  .refine(
    (input): input is ListCommentThreadsInput => {
      if (input.cursor !== undefined) {
        return (
          input.video === undefined &&
          input.channel === undefined &&
          input.order === undefined &&
          input.pageSize === undefined
        )
      }
      if (input.video !== undefined) {
        return input.channel === undefined
      }
      return input.channel !== undefined && input.order !== 'relevance'
    },
    { error: 'Pass one video or channel, or cursor alone. Only a video supports relevance order.' },
  )
  .meta({
    oneOf: [{ required: ['video'] }, { required: ['channel'] }, { required: ['cursor'] }],
    allOf: [
      { if: { required: ['cursor'] }, then: { maxProperties: 1 } },
      { if: { required: ['channel'] }, then: { properties: { order: { const: 'time' } } } },
    ],
  })
