import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/**
 * Builds a schema for a single video's partial videos.list response. An empty items array is valid.
 *
 * @param videoId - Requested ID against which each returned ID is checked.
 * @returns A schema accepting zero or one matching item and trimming its audio language.
 *
 * @example
 * ```ts
 * audioLanguageResponseSchema('dQw4w9WgXcQ').parse({
 *   items: [{ id: 'dQw4w9WgXcQ', snippet: { defaultAudioLanguage: ' en ' } }],
 * }) // The parsed language is 'en'.
 * ```
 */
const audioLanguageResponseSchema = (videoId: string) =>
  z.object({
    items: z
      .array(
        z.object({
          id: z.literal(videoId, { error: 'Expected the requested video ID' }),
          snippet: z.object({ defaultAudioLanguage: z.string().trim().nullish() }).nullish(),
        }),
      )
      .max(1, { error: 'Expected at most one video' }),
  })

/**
 * Looks up the default audio language used to select a subtitle track.
 *
 * @param videoId - Normalized ID of the video whose subtitles were listed.
 * @param youtubeClient - Shared API-key client.
 * @param signal - Cancellation and deadline signal for the complete transcript request.
 * @returns A promise resolving to the language, or null for a missing video or missing or blank
 * language. Transport failures are forwarded and malformed responses produce a validation failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchDefaultAudioLanguage = async (
  videoId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<string | null>> => {
  const params = {
    id: [videoId],
    part: ['id', 'snippet'],
    fields: 'items(id,snippet/defaultAudioLanguage)',
  }
  const response = await requestYoutubeApi(
    (options) => youtubeClient.videos.list(params, options),
    signal,
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }

  const parsed = audioLanguageResponseSchema(videoId).safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  return success(parsed.data.items[0]?.snippet?.defaultAudioLanguage || null)
}
