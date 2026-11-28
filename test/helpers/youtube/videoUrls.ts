import { VIDEO_ID_REGEX } from '#src/videoId'
import { YTF } from '#test/fixtures/youtube'

/** Options for constructing a valid fixture video URL. */
export type VideoUrlOptions = {
  /** Video ID. Defaults to `YTF.VIDEO_ID.DEFAULT`. */
  videoId?: string
  /** URL format. Defaults to `watch`. */
  format?: 'watch' | 'shortened'
  /** Playback offset in seconds, included as the `t` query parameter when supplied. */
  startAtSeconds?: number
}

/**
 * Create an HTTPS YouTube URL for valid test inputs.
 * The video ID uses the production format rule. Availability and visibility of the video are outside its scope.
 * Write invalid hosts, protocols or paths directly in the tests that exercise them.
 *
 * @param options - Optional video ID, URL format and playback offset. Defaults to the standard fixture watch URL.
 * @returns A syntactically valid test URL.
 * @throws A TypeError for an invalid video ID or format.
 * @throws A RangeError for a negative or unsafe integer playback offset.
 */
export const createVideoUrl = (options: VideoUrlOptions = {}): string => {
  const { videoId = YTF.VIDEO_ID.DEFAULT, format = 'watch', startAtSeconds } = options

  if (!VIDEO_ID_REGEX.test(videoId)) {
    throw new TypeError('Invalid fixture video ID.')
  }

  if (format !== 'watch' && format !== 'shortened') {
    throw new TypeError('Invalid fixture URL format.')
  }

  if (
    startAtSeconds !== undefined &&
    (!Number.isSafeInteger(startAtSeconds) || startAtSeconds < 0)
  ) {
    throw new RangeError('Invalid fixture start time.')
  }

  const host = format === 'watch' ? `www.${YTF.DOMAINS.WATCH}` : YTF.DOMAINS.SHORTENED
  const pathname = format === 'watch' ? '/watch' : `/${videoId}`
  const query = format === 'watch' ? [`v=${videoId}`] : []

  if (startAtSeconds !== undefined) {
    query.push(`t=${startAtSeconds}`)
  }

  const queryString = query.length === 0 ? '' : `?${query.join('&')}`

  return `https://${host}${pathname}${queryString}`
}
