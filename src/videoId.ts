import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * Pattern for video IDs in tool inputs and API responses.
 *
 * @remarks
 * Accepts exactly 11 ASCII letters, digits, hyphens, or underscores.
 * Existence and visibility are checked separately by YouTube.
 *
 * @see {@link https://developers.google.com/google-ads/api/docs/account-management/linking-youtube | Video ID length}
 * @see {@link https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_video.py | yt-dlp implementation of accepted characters}
 */
export const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/

// Maps each hostname to its video ID extraction rules.
const URL_FORMAT_BY_HOST: ReadonlyMap<string, 'youtube' | 'watch' | 'shortened' | 'embed'> =
  new Map([
    ['youtube.com', 'youtube'],
    ['www.youtube.com', 'youtube'],
    ['m.youtube.com', 'youtube'],
    ['music.youtube.com', 'watch'],
    ['youtu.be', 'shortened'],
    ['www.youtu.be', 'shortened'],
    ['youtube-nocookie.com', 'embed'],
    ['www.youtube-nocookie.com', 'embed'],
  ])

/**
 * Extracts and validates a video ID from a YouTube URL or raw ID.
 *
 * @remarks
 * Supported input forms include the following.
 *
 * - Raw ID of 11 ASCII letters, digits, underscores, or hyphens.
 * - Watch, Shorts, live, embed, and v URLs on youtube.com, www.youtube.com, or m.youtube.com.
 * - Watch URLs on music.youtube.com.
 * - Short URLs on youtu.be or www.youtu.be.
 * - Embed URLs on youtube-nocookie.com or www.youtube-nocookie.com.
 *
 * URLs must use HTTP or HTTPS.
 * For watch URLs, the ID comes from the v parameter on /watch. Short URLs carry it in the path.
 * Other accepted paths must exactly match /shorts/ID, /live/ID, /embed/ID, or /v/ID.
 * The /embed/videoseries and /embed/live_stream paths are excluded because they do not identify one video.
 * Unrelated query parameters and URL fragments are ignored.
 * Path candidates receive no extra URL decoding, and input is used without trimming.
 *
 * Malformed input yields a failure result identifying a URL, protocol, host, path, or ID error.
 * Validation runs locally without logging or checking the video's existence or visibility.
 *
 * @param video - A supported video URL or a raw video ID.
 * @returns A result containing the video ID on success or an AppError on failure.
 *
 * @example
 * ```ts
 * normalizeVideoId('https://youtu.be/dQw4w9WgXcQ?t=90')
 * // => { ok: true, data: 'dQw4w9WgXcQ' }
 * ```
 */
export const normalizeVideoId = (video: string): Result<string> => {
  if (VIDEO_ID_REGEX.test(video)) {
    return success(video)
  }

  const url = URL.parse(video)
  if (url === null) {
    return failure(EN.INPUT_INVALID_VIDEO)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return failure(EN.INPUT_UNSUPPORTED_PROTOCOL)
  }

  const urlFormat = URL_FORMAT_BY_HOST.get(url.hostname)
  if (urlFormat === undefined) {
    return failure(EN.INPUT_UNSUPPORTED_HOST)
  }

  const videoId = ((): string | null => {
    switch (urlFormat) {
      case 'watch':
        return url.pathname === '/watch' ? url.searchParams.get('v') : null
      case 'shortened':
        return url.pathname.slice(1)
      case 'youtube':
      case 'embed': {
        if (urlFormat === 'youtube' && url.pathname === '/watch') {
          return url.searchParams.get('v')
        }

        // These embed paths identify a playlist or channel.
        if (url.pathname === '/embed/videoseries' || url.pathname === '/embed/live_stream') {
          return null
        }

        const pattern =
          urlFormat === 'youtube' ? /^\/(?:shorts|live|embed|v)\/([^/]+)$/ : /^\/embed\/([^/]+)$/

        return url.pathname.match(pattern)?.[1] ?? null
      }
    }
  })()

  if (videoId === null) {
    return failure(EN.INPUT_UNSUPPORTED_URL)
  }
  if (!VIDEO_ID_REGEX.test(videoId)) {
    return failure(EN.INPUT_INVALID_VIDEO_ID)
  }

  return success(videoId)
}
