import type { MediaResolution } from '#src/videoAnalysis'

// The token estimates, the token limit, and the time limit are provisional values based on the
// Gemini documentation. Replace them with values measured with the implemented tool before release.

/**
 * Estimated tokens for one video frame at each media resolution.
 *
 * @remarks
 * The unspecified entry applies when the input omits mediaResolution and Gemini uses its default.
 * The satisfies check requires one entry for every MEDIA_RESOLUTIONS value and for unspecified.
 */
export const TOKENS_PER_FRAME = {
  unspecified: 70,
  low: 70,
  medium: 70,
  high: 280,
  // Not documented. Assumes another fourfold step beyond high, erring toward a larger estimate.
  ultra_high: 1_120,
} as const satisfies Record<MediaResolution | 'unspecified', number>

/** Estimated tokens for one second of audio. */
export const AUDIO_TOKENS_PER_SECOND = 25

/**
 * Upper limit of estimated tokens for one analysis request.
 *
 * @remarks
 * Allows 900 seconds at one frame per second without a media resolution: (70 + 25) * 900.
 */
export const MAX_ANALYSIS_TOKENS = 85_500

/** Frames per second assumed for the estimate when the input omits fps. Gemini's default is 1. */
export const DEFAULT_ESTIMATE_FPS = 1

/** Time limit for the Gemini call, in milliseconds. */
export const ANALYSIS_TIMEOUT_MS = 50_000
