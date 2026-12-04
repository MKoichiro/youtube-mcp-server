import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { parsePlaylistForUpdate, type PlaylistForUpdate } from './parsePlaylistForUpdate.ts'

/**
 * Reads the original text, registered translations, and resource tag for a conditional update.
 *
 * @param playlistId - Normalized ID already confirmed to belong to the selected channel.
 * @param includeStatus - Whether the update will change visibility and must preserve podcast status.
 * @param youtubeClient - OAuth client obtained for write access at the start of the operation.
 * @param signal - Cancels the request and the response-body read.
 * @returns A promise resolving to the values and quoted tag, error 3305 for an empty list,
 * error 3006 for an invalid response, or the failure from the request.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchPlaylistForUpdate = async (
  playlistId: string,
  includeStatus: boolean,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<PlaylistForUpdate>> => {
  signal.throwIfAborted()
  const part = ['snippet', 'localizations']
  const fields = ['id', 'etag', 'snippet(title,description,defaultLanguage)', 'localizations']
  if (includeStatus) {
    part.push('status')
    // Request visibility so the status object is present even when podcastStatus is absent.
    fields.push('status(privacyStatus,podcastStatus)')
  }

  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.playlists.list(
        { id: [playlistId], part, fields: `items(${fields.join(',')})` },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'playlists.list', authMethod: 'oauth', hasPageToken: false },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }

  const parsed = parsePlaylistForUpdate(response.data, playlistId, includeStatus)
  if (!parsed.ok) {
    return parsed
  }
  if (parsed.data === null) {
    return failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
      params: {
        reason: 'YouTube did not return the playlist when its current settings were requested',
      },
    })
  }
  return success(parsed.data)
}
