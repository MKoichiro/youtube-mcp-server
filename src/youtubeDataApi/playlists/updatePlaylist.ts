import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { mapPlaylistManagementFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import {
  classifyPlaylistManagementResponse,
  type PlaylistUpdateBody,
} from './classifyPlaylistManagementResponse.ts'
import type { PlaylistForUpdate } from './parsePlaylistForUpdate.ts'

/** Editable values after the tool has validated the user's input. */
export interface PlaylistEditFields {
  readonly title: string
  readonly description: string
  readonly privacyStatus: NonNullable<PlaylistUpdateBody['status']>['privacyStatus']
}

/** One or more edits. Omitted fields retain their current values. */
export type PlaylistEdits = Partial<PlaylistEditFields> &
  (
    | Pick<PlaylistEditFields, 'title'>
    | Pick<PlaylistEditFields, 'description'>
    | Pick<PlaylistEditFields, 'privacyStatus'>
  )

/** Result of one conditional update, retaining the application error on failure. */
export type UpdatePlaylistOutcome =
  | { readonly status: 'updated' }
  | { readonly status: 'notExecuted' | 'failed' | 'unconfirmed'; readonly error: AppError }

/**
 * Updates an owned playlist once if its resource tag still matches.
 *
 * @param original - Values and quoted resource tag returned by fetchPlaylistForUpdate.
 * @param edits - Validated changes. An empty description explicitly clears it.
 * @param channel - OAuth client and channel check obtained at the start of the operation.
 * @param signal - Cancels the channel check, update request, and response-body read.
 * @returns The confirmed update or its failure. Missing required status data or a failed
 * channel check prevents dispatch. A rejection is failed and an unknown effect is unconfirmed.
 * @throws Propagates cancellation and unexpected setup errors.
 */
export const updatePlaylist = async (
  original: PlaylistForUpdate,
  edits: PlaylistEdits,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<UpdatePlaylistOutcome> => {
  signal.throwIfAborted()
  const { privacyStatus } = edits
  if (privacyStatus !== undefined && original.status === undefined) {
    return { status: 'notExecuted', error: new AppError(EN.YOUTUBE_RESPONSE_INVALID) }
  }

  const description = edits.description ?? original.snippet.description
  const { defaultLanguage } = original.snippet
  const podcastStatus = original.status?.podcastStatus
  const status =
    privacyStatus === undefined
      ? undefined
      : { privacyStatus, ...(podcastStatus === undefined ? {} : { podcastStatus }) }
  const body: PlaylistUpdateBody = {
    id: original.id,
    snippet: {
      title: edits.title ?? original.snippet.title,
      ...(description === undefined ? {} : { description }),
      ...(defaultLanguage === undefined ? {} : { defaultLanguage }),
    },
    ...(status === undefined ? {} : { status }),
  }
  const part = body.status === undefined ? ['snippet'] : ['snippet', 'status']

  const confirmed = await channel.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return { status: 'notExecuted', error: confirmed.error }
  }

  const response = await sendYoutubeApiRequest((options) => {
    const headers = new Headers(options.headers)
    headers.set('If-Match', original.etag)
    return channel.youtubeClient.playlists.update(
      { part, requestBody: body },
      { ...options, headers, redirect: 'error' },
    )
  }, signal)
  signal.throwIfAborted()

  const method = 'playlists.update'
  const outcome = classifyPlaylistManagementResponse({ method, body }, response)
  if (outcome.kind === 'updated') {
    return { status: 'updated' }
  }
  if (outcome.kind === 'rejected') {
    const { error } = mapPlaylistManagementFailure(outcome)
    return { status: 'failed', error }
  }
  const { error } = mapPlaylistManagementFailure({ kind: 'unconfirmed', method })
  return { status: 'unconfirmed', error }
}
