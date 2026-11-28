import type { VideosRequest } from '#src/youtubeDataApi/videoInfo/types'

import type { ResolvedVideoOptions } from './resolveVideoOptions.ts'

/**
 * Builds one API request from normalized IDs and the effective options for all valid inputs.
 *
 * @remarks
 * Request descriptions or tags when any input needs them. Per-input truncation happens after
 * retrieval.
 * Multiple inputs can refer to one ID. The ID array is copied as supplied, including an empty array.
 *
 * @param videoIds - Normalized, deduplicated IDs to fetch.
 * @param resolvedOptions - Effective settings for each valid input, including repeated IDs.
 * @param language - Preferred language for the request. Omit to leave the API language unspecified.
 * @returns The IDs and the language, description, and tag settings for the batch.
 */
export const createVideosRequest = (
  videoIds: readonly string[],
  resolvedOptions: readonly ResolvedVideoOptions[],
  language?: string,
): VideosRequest => ({
  videoIds: [...videoIds],
  ...(language === undefined ? {} : { language }),
  includeDescription: resolvedOptions.some(({ descriptionMaxChars }) => descriptionMaxChars !== 0),
  includeTags: resolvedOptions.some(({ tags }) => tags),
})
