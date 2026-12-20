import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Reads raw rows before inspecting pagination or display fields.
 *
 * @example
 * ```json
 * { "items": [] }
 * ```
 */
const rowsSchema = z.object({ items: z.array(z.unknown()).optional() })

/**
 * Reads each available subscriber ID independently. A malformed sibling must not hide a mismatch.
 * The complete row schema below checks missing IDs and malformed values.
 *
 * @example
 * ```json
 * { "snippet": { "channelId": "UC0123456789012345678901" } }
 * ```
 */
const subscriberIdsSchema = z.object({
  snippet: z.object({ channelId: z.string() }).nullable().catch(null),
  subscriberSnippet: z.object({ channelId: z.string() }).nullable().catch(null),
})

/**
 * Checks only the destination, so an identified row can retain its own validation error.
 *
 * @example
 * ```json
 * { "snippet": { "resourceId": { "kind": "youtube#channel", "channelId": "UCabcdefghijklmnopqrstuv" } } }
 * ```
 */
const targetSchema = z.object({
  snippet: z.object({
    resourceId: z.object({
      kind: z.literal('youtube#channel'),
      channelId: z.string().regex(CHANNEL_ID_REGEX),
    }),
  }),
})

/**
 * Validates the counts and continuation independently of the returned rows.
 *
 * @example
 * ```json
 * { "pageInfo": { "totalResults": 100, "resultsPerPage": 50 }, "nextPageToken": "next" }
 * ```
 */
const paginationSchema = z.object({
  pageInfo: z
    .object({
      totalResults: z.int().nonnegative().nullish(),
      resultsPerPage: z.int().nonnegative().nullish(),
    })
    .nullish(),
  nextPageToken: z.string().min(1).nullable().default(null),
})

/**
 * Reads only requested fields. Both snippets identify the subscriber, while resourceId identifies
 * the destination. A row must carry at least one subscriber ID.
 *
 * @param includeDescription - Whether the request selected both description fields.
 * @returns A schema for one subscription and its optional subscriber display information.
 *
 * @example
 * ```ts
 * createSubscriptionSchema(true).parse({
 *   id: 'subscription-1',
 *   snippet: {
 *     channelId: 'UC0123456789012345678901',
 *     resourceId: { kind: 'youtube#channel', channelId: 'UCabcdefghijklmnopqrstuv' },
 *   },
 * })
 * ```
 */
const createSubscriptionSchema = (includeDescription: boolean) => {
  const display = {
    channelId: z.string().regex(CHANNEL_ID_REGEX).nullish(),
    title: z.string().nullish(),
    description: includeDescription
      ? z.string().nullish()
      : z
          .unknown()
          .transform(() => undefined)
          .optional(),
    thumbnails: z
      .record(
        z.string(),
        z.object({
          url: z.string().min(1),
          width: z.int().nonnegative().nullable().default(null),
          height: z.int().nonnegative().nullable().default(null),
        }),
      )
      .nullish(),
  }
  return z
    .object({
      id: z.string().min(1),
      snippet: targetSchema.shape.snippet.extend({
        ...display,
        publishedAt: z.iso.datetime({ offset: true }).nullish(),
      }),
      subscriberSnippet: z.object(display).nullish(),
      contentDetails: z
        .object({
          totalItemCount: z.int().nonnegative().nullish(),
          newItemCount: z.int().nonnegative().nullish(),
          activityType: z.string().nullish(),
        })
        .nullish(),
    })
    .refine(
      ({ snippet, subscriberSnippet }) =>
        snippet.channelId != null || subscriberSnippet?.channelId != null,
    )
}

/**
 * An identified subscription with verified ownership and unabridged text.
 *
 * @useDeclaredType
 */
export type SubscriptionMetadata = z.output<ReturnType<typeof createSubscriptionSchema>>

/** One page in API order. Identified row errors remain available to targeted lookups. */
export interface SubscriptionsPage {
  readonly items: readonly {
    readonly channelId: string
    readonly subscription: Result<SubscriptionMetadata>
  }[]
  readonly pageInfo: {
    readonly totalResults: number | null
    readonly resultsPerPage: number | null
  }
  readonly nextPageToken: string | null
}

/**
 * Checks every subscriber before interpreting any subscription. An unidentifiable destination
 * invalidates the page. A malformed registration with a known destination retains that ID.
 *
 * @param value - Unvalidated response body of subscriptions.list.
 * @param activeChannelId - Channel selected when read access was obtained.
 * @param includeDescription - Whether the request selected descriptions.
 * @returns One page with per-channel results, error 3211 for any different subscriber,
 * or error 3006 for invalid pagination, missing rows or an unidentifiable destination.
 */
export const parseSubscriptionsPage = (
  value: unknown,
  activeChannelId: string,
  includeDescription: boolean,
): Result<SubscriptionsPage> => {
  const rows = rowsSchema.safeParse(value)
  if (!rows.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  const { items } = rows.data
  for (const row of items ?? []) {
    const ids = subscriberIdsSchema.safeParse(row)
    if (!ids.success) {
      continue
    }
    const { snippet, subscriberSnippet } = ids.data
    if (
      (snippet && snippet.channelId !== activeChannelId) ||
      (subscriberSnippet && subscriberSnippet.channelId !== activeChannelId)
    ) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }
  }

  const pagination = paginationSchema.safeParse(value)
  if (!pagination.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  const { pageInfo, nextPageToken } = pagination.data
  const totalResults = pageInfo?.totalResults ?? null
  if (items === undefined && (totalResults !== 0 || nextPageToken !== null)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }

  const schema = createSubscriptionSchema(includeDescription)
  const results: SubscriptionsPage['items'][number][] = []
  for (const row of items ?? []) {
    const parsed = schema.safeParse(row)
    if (parsed.success) {
      results.push({
        channelId: parsed.data.snippet.resourceId.channelId,
        subscription: success(parsed.data),
      })
      continue
    }
    const target = targetSchema.safeParse(row)
    if (!target.success) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    results.push({
      channelId: target.data.snippet.resourceId.channelId,
      subscription: failure(EN.YOUTUBE_RESPONSE_INVALID),
    })
  }
  return success({
    items: results,
    pageInfo: { totalResults, resultsPerPage: pageInfo?.resultsPerPage ?? null },
    nextPageToken,
  })
}
