import type { MediaResolution } from '#src/videoAnalysis'

// The token estimates and the token limit follow gemini-4-hydrogen, the default model, as measured
// on 2026-12-11. Other models may use different numbers of tokens and more time for the same range.

/**
 * Estimated tokens for one video frame at each media resolution.
 *
 * @remarks
 * The unspecified entry applies when the input omits mediaResolution and Gemini uses its default.
 * The satisfies check requires one entry for every MEDIA_RESOLUTIONS value and for unspecified.
 *
 * Each value is the video tokens per frame that gemini-4-hydrogen counted in measurements on
 * 2026-12-11, 71 for unspecified, low, and medium and 269 for high, plus the 2 text tokens per
 * frame that it also counted. At two frames per second it counted about 77 video tokens per frame,
 * so above one frame per second the estimate is lower than the actual count.
 */
export const TOKENS_PER_FRAME = {
  unspecified: 73,
  low: 73,
  medium: 73,
  high: 271,
} as const satisfies Record<MediaResolution | 'unspecified', number>

/**
 * Estimated tokens for one second of audio.
 *
 * @remarks
 * In measurements on 2026-12-11, gemini-4-hydrogen counted 30 video tokens per second that did not
 * depend on fps, which are taken as audio. The value adds the 2 text tokens per second that it also
 * counted.
 */
export const AUDIO_TOKENS_PER_SECOND = 32

/**
 * Upper limit of estimated tokens for one analysis request.
 *
 * @remarks
 * Allows 900 seconds at one frame per second without a media resolution: (73 + 32) * 900. In
 * measurements on 2026-12-11 on the paid tier, gemini-4-hydrogen answered in 20 to 42 seconds for
 * ranges of 928 to 984 seconds and took 51 to 64 seconds for 3,588 seconds, beyond
 * ANALYSIS_TIMEOUT_MS. Settings with more tokens per second get a shorter range, but response time
 * does not follow tokens alone: on the free tier, 300 seconds at two frames per second took 53
 * seconds. Such settings may time out within this limit.
 */
export const MAX_ANALYSIS_TOKENS = 94_500

/** Frames per second assumed for the estimate when the input omits fps. Gemini's default is 1. */
export const DEFAULT_ESTIMATE_FPS = 1

/**
 * Shortest part of the requested range, in seconds, to leave for a following request.
 *
 * @remarks
 * When the token limit would leave a shorter part, the range extends to the requested end instead,
 * so the estimate may exceed MAX_ANALYSIS_TOKENS by up to this many seconds. YouTube reports some
 * videos 1 second longer than the player shows. In requests on 2026-12-11, Gemini rejected ranges
 * that started in the last second of two such videos with HTTP 400, saying that the media was
 * empty, and accepted ranges that started 2 seconds before the reported end.
 */
export const MIN_REMAINING_SECONDS = 2

/**
 * Time limit for the Gemini call, in milliseconds.
 *
 * @remarks
 * Shorter than the 60-second request timeout that clients of the TypeScript MCP SDK use by default,
 * so that the client receives error 3407 instead of giving up first. The limit starts after the
 * videos.list call, which has its own 10-second limit.
 */
export const ANALYSIS_TIMEOUT_MS = 50_000
