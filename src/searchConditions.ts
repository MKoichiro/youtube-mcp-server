import { z } from 'zod'

/** Default targets when no explicit target or target-specific filter is present. */
export const SEARCH_TYPES = ['video', 'channel', 'playlist'] as const

/** One kind of resource returned by a public search. */
export type SearchType = (typeof SEARCH_TYPES)[number]

/**
 * Targets supplied explicitly or stored in a continuation.
 *
 * @example
 * ```json
 * ["video", "playlist"]
 * ```
 */
export const searchTypesSchema = z.array(z.enum(SEARCH_TYPES)).min(1)

/**
 * Supplying any of these fields restricts the search to videos, even for the value "any".
 *
 * @example
 * ```ts
 * videoFilterFields.videoCaption.parse('closedCaption')
 * ```
 */
const videoFilterFields = {
  location: z.string().describe('Video location as latitude,longitude. Use with locationRadius.'),
  locationRadius: z.string().describe('Radius around location in m, km, ft or mi, up to 1,000 km.'),
  videoCategoryId: z.string().describe('YouTube video category ID.'),
  videoDuration: z.enum(['any', 'short', 'medium', 'long']).describe('Video duration category.'),
  videoDefinition: z.enum(['any', 'standard', 'high']).describe('Video definition.'),
  videoDimension: z.enum(['any', '2d', '3d']).describe('Video dimension.'),
  videoCaption: z.enum(['any', 'closedCaption', 'none']).describe('Video caption availability.'),
  eventType: z.enum(['none', 'upcoming', 'live', 'completed']).describe('Live broadcast status.'),
  videoType: z.enum(['any', 'movie', 'episode']).describe('Video format or program type.'),
  videoLicense: z.enum(['any', 'youtube', 'creativeCommon']).describe('Video license.'),
  videoEmbeddable: z.enum(['any', 'true']).describe('Restrict to embeddable videos with "true".'),
  videoSyndicated: z
    .enum(['any', 'true'])
    .describe('Use "true" for videos playable outside YouTube.'),
  videoPaidProductPlacement: z
    .enum(['any', 'true'])
    .describe('Use "true" for videos with paid promotion.'),
}

/**
 * Search fields that keep the same name and value from the public input to search.list.
 * YouTube checks the format of dates, location, language, region and category identifiers.
 *
 * @example
 * ```json
 * { "q": "Kyoto", "order": "date", "videoCaption": "closedCaption" }
 * ```
 */
export const searchFiltersSchema = z
  .strictObject({
    q: z
      .string()
      .describe(
        'Search terms, including YouTube search operators. Omit q to search by filters alone.',
      ),
    order: z
      .enum(['relevance', 'date', 'rating', 'viewCount', 'title', 'videoCount'])
      .describe('Order of results. May be used alone.'),
    safeSearch: z.enum(['none', 'moderate', 'strict']).describe('Restricted content filtering.'),
    regionCode: z
      .string()
      .describe('Two-letter viewing country code. Omit for the YouTube default.'),
    relevanceLanguage: z
      .string()
      .describe('Preferred result language, such as ja, zh-Hans or zh-Hant.'),
    publishedAfter: z
      .string()
      .describe('Earliest publication time, in RFC 3339 format with time zone.'),
    publishedBefore: z
      .string()
      .describe('Latest publication time, in RFC 3339 format with time zone.'),
    topicId: z.string().describe('YouTube topic ID.'),
    channelType: z.enum(['any', 'show']).describe('Channel category. Searches channels only.'),
    ...videoFilterFields,
  })
  .exactPartial()

/** Optional search criteria shared by the initial request and all subsequent pages. */
export type SearchFilters = z.output<typeof searchFiltersSchema>

/** Search criteria after target selection and any channel lookup. */
export type SearchConditions = SearchFilters & {
  readonly type: readonly SearchType[]
  readonly channelId?: string
}

/**
 * Checks the query and determines compatible resource types for both initial and saved searches.
 *
 * @param filters - Validated filters, including any explicit video or channel restrictions.
 * @param types - Explicit targets, or undefined to infer them from the filters.
 * @returns The distinct targets in request order, or a reason naming only the conflicting fields.
 */
export const resolveSearchCriteria = (
  filters: SearchFilters,
  types?: readonly SearchType[],
): { type: SearchType[] } | { reason: string } => {
  if (filters.q?.trim() === '') {
    return { reason: 'Provide at least one non-whitespace character in q or omit it.' }
  }
  const videoFilter = Object.keys(videoFilterFields).find((key) => Object.hasOwn(filters, key))
  if (videoFilter !== undefined && filters.channelType !== undefined) {
    return { reason: `${videoFilter} and channelType cannot be combined.` }
  }

  const required =
    videoFilter !== undefined ? 'video' : filters.channelType !== undefined ? 'channel' : undefined
  if (required === undefined) {
    return { type: [...new Set(types ?? SEARCH_TYPES)] }
  }
  if (types?.some((type) => type !== required)) {
    return { reason: `${videoFilter ?? 'channelType'} requires types to contain only ${required}.` }
  }
  return { type: [required] }
}
