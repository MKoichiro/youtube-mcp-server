import { z } from 'zod'

import type { SearchType } from '#src/searchConditions'

const SEARCH_URL_PREFIXES = {
  video: 'https://www.youtube.com/watch?v=',
  channel: 'https://www.youtube.com/channel/',
  playlist: 'https://www.youtube.com/playlist?list=',
} as const satisfies Record<SearchType, string>

/**
 * Builds the canonical URL used to present and verify a search result.
 *
 * @param type - Kind of resource identified by the result.
 * @param id - The resource's own ID, already validated for its type.
 * @returns The YouTube page for this resource.
 */
export const searchResultUrl = (type: SearchType, id: string): string =>
  SEARCH_URL_PREFIXES[type] + id

/**
 * Known broadcast states of a search result. The value "none" is distinct from a missing state.
 *
 * @example
 * ```ts
 * searchBroadcastContentSchema.parse('none')
 * ```
 */
export const searchBroadcastContentSchema = z.enum(['none', 'upcoming', 'live', 'completed'])
