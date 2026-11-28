import type { AppError } from '#src/errors/index'
import type { Result } from '#src/result/index'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'

import { projectVideoInfo } from './projectVideoInfo.ts'
import type { ResolvedVideoOptions } from './resolveVideoOptions.ts'
import type { VideoResultItem } from './schema/structuredContentSchema.ts'

/** One video input after ID normalization and option resolution. */
export type NormalizedVideoInput = {
  /** Original input string. */
  readonly input: string
  /** Normalized ID or the validation failure for this input. */
  readonly normalizedIdResult: Result<string>
  /** Effective options for this input. */
  readonly options: ResolvedVideoOptions
}

/**
 * Builds a public error item from an input-specific failure.
 *
 * @param input - Original video reference.
 * @param error - Application error containing the public code and message.
 * @returns The input with a null result and the public error.
 */
const createFailedItem = (input: string, { code, message }: AppError): VideoResultItem => ({
  input,
  result: null,
  error: { code, message },
})

/**
 * Builds one public result for each input, preserving order and duplicates.
 *
 * @remarks
 * An invalid reference or malformed video produces an error for that input. A video omitted by the
 * API has both result and error set to null.
 *
 * @param inputs - Normalized inputs in request order.
 * @param videoResults - Metadata or a parsing failure for each ID returned by the API.
 * @param retrievedAt - UTC ISO 8601 timestamp shared by videos from this response. Unused when no
 * input succeeds.
 * @returns Results in the same order and quantity as the inputs.
 */
export const buildVideoResultItems = (
  inputs: readonly NormalizedVideoInput[],
  videoResults: ReadonlyMap<string, Result<VideoMetadata>>,
  retrievedAt: string,
): VideoResultItem[] =>
  inputs.map(({ input, normalizedIdResult, options }) => {
    if (!normalizedIdResult.ok) {
      return createFailedItem(input, normalizedIdResult.error)
    }

    // A missing video has no per-input error.
    const videoResult = videoResults.get(normalizedIdResult.data)
    if (videoResult === undefined) {
      return { input, result: null, error: null }
    } else if (!videoResult.ok) {
      return createFailedItem(input, videoResult.error)
    }

    return {
      input,
      // Apply this input's options to the retrieved metadata.
      result: projectVideoInfo(videoResult.data, options, retrievedAt),
      error: null,
    }
  })
