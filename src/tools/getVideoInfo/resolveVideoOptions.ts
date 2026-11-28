import type { VideoGlobalOptions, VideoLocalOptions } from './schema/inputSchema.ts'
import { GET_VIDEO_INFO_DEFAULTS } from './schema/inputSchema.ts'

/** Effective description and tag settings for one video. */
export type ResolvedVideoOptions = {
  /**
   * Description limit. Zero omits the field, minus one keeps the full text, and a positive value
   * caps the length.
   */
  readonly descriptionMaxChars: number
  /** Whether to include tags in the public result. */
  readonly tags: boolean
}

/**
 * Resolves the description limit and tag setting independently for one input.
 *
 * @remarks
 * Each setting takes the first defined value from local options, global options, and server
 * defaults. Explicit zero, minus one, and false are preserved.
 * Language applies to the API request as a whole.
 *
 * @param localOptions - Validated per-video settings. Omit to inherit global settings.
 * @param globalOptions - Validated request-wide settings. Omit to inherit defaults.
 * @returns Both settings with their effective values.
 */
export const resolveVideoOptions = (
  localOptions?: VideoLocalOptions,
  globalOptions?: VideoGlobalOptions,
): ResolvedVideoOptions => ({
  descriptionMaxChars:
    localOptions?.descriptionMaxChars ??
    globalOptions?.descriptionMaxChars ??
    GET_VIDEO_INFO_DEFAULTS.DEFAULT_DESCRIPTION_MAX_CHARS,
  tags: localOptions?.tags ?? globalOptions?.tags ?? GET_VIDEO_INFO_DEFAULTS.TAGS,
})
