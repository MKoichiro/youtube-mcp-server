import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Input rule for a raw playlist ID or a URL's list parameter.
 *
 * @remarks
 * The YouTube Data API defines a playlist ID as a string without specifying its character set.
 * Following NewPipeExtractor and yt-dlp, accept ASCII letters, digits, hyphens, and underscores.
 * Length and prefix are unrestricted. YouTube verifies existence and access when listing playlist data.
 * Revisit the character set if YouTube returns an ID outside it.
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/playlists#id | YouTube playlist ID definition}
 * @see {@link https://github.com/TeamNewPipe/NewPipeExtractor/blob/dev/extractor/src/main/java/org/schabi/newpipe/extractor/services/youtube/linkHandler/YoutubePlaylistLinkHandlerFactory.java#L43-L51 | Character check for the list query parameter}
 * @see {@link https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_base.py#L483 | Playlist ID character and prefix recognition}
 */
export const PLAYLIST_ID_REGEX = /^[A-Za-z0-9_-]+$/

/**
 * Extracts an ID from a raw playlist ID or a YouTube playlist page URL.
 *
 * @remarks
 * Supported URLs use HTTPS, www.youtube.com, and the /playlist path.
 * Exactly one list parameter is required. Other query parameters and the fragment are ignored.
 * The decoded list value follows the same rules as a raw ID.
 * Parsing is local. YouTube checks playlist existence and access when the list is requested.
 *
 * @param playlist - A playlist ID or playlist page URL.
 * @returns The playlist ID, or error 2007 for an invalid input format.
 *
 * @example
 * ```ts
 * normalizePlaylistId('https://www.youtube.com/playlist?list=PL123_456-789&si=share')
 * // => { ok: true, data: 'PL123_456-789' }
 * ```
 */
export const normalizePlaylistId = (playlist: string): Result<string> => {
  if (PLAYLIST_ID_REGEX.test(playlist)) {
    return success(playlist)
  }

  // Reject missing slashes, whitespace, and backslashes that URL.parse might otherwise repair.
  if (!/^https:\/\//i.test(playlist) || /[\s\\]/u.test(playlist)) {
    return failure(EN.INPUT_INVALID_PLAYLIST)
  }

  const url = URL.parse(playlist)
  if (
    url?.origin !== 'https://www.youtube.com' ||
    url.pathname !== '/playlist' ||
    url.username !== '' ||
    url.password !== ''
  ) {
    return failure(EN.INPUT_INVALID_PLAYLIST)
  }

  const ids = url.searchParams.getAll('list')
  const [id] = ids
  if (ids.length !== 1 || id === undefined || !PLAYLIST_ID_REGEX.test(id)) {
    return failure(EN.INPUT_INVALID_PLAYLIST)
  }

  return success(id)
}
