import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { mapPlaylistManagementFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import {
  buildPlaylistUpdateText,
  type PlaylistTextEdit,
  type PlaylistTextFields,
} from './buildPlaylistUpdateText.ts'
import {
  classifyPlaylistManagementResponse,
  type PlaylistUpdateBody,
} from './classifyPlaylistManagementResponse.ts'
import type { PlaylistForUpdate } from './parsePlaylistForUpdate.ts'

/** Editable values after the tool has validated the user's input. */
export interface PlaylistEditFields extends PlaylistTextFields {
  readonly title: string
  readonly description: string
  readonly privacyStatus: NonNullable<PlaylistUpdateBody['status']>['privacyStatus']
}

/** One or more edits. A target language selects the text to edit. */
export type PlaylistEdits = Partial<PlaylistEditFields> &
  (PlaylistTextEdit | Pick<PlaylistEditFields, 'privacyStatus'>)

/** Result of one conditional update, retaining the application error on failure. */
export type UpdatePlaylistOutcome =
  | { readonly status: 'updated' }
  | { readonly status: 'notExecuted' | 'failed' | 'unconfirmed'; readonly error: AppError }

/**
 * Checks whether the request changes text or assigns an original language.
 *
 * @param edits - Validated changes, which may only set visibility.
 * @returns True if the text builder needs the edit, including an explicitly empty description.
 */
const hasTextEdit = (edits: PlaylistEdits): edits is PlaylistEdits & PlaylistTextEdit =>
  edits.originalLanguage !== undefined ||
  edits.title !== undefined ||
  edits.description !== undefined

/**
 * Updates an owned playlist once if its resource tag still matches.
 *
 * @param original - Values and quoted resource tag returned by fetchPlaylistForUpdate.
 * @param edits - Validated changes. An empty description explicitly clears it.
 * @param channel - OAuth client and channel check obtained at the start of the operation.
 * @param signal - Cancels the channel check, update request, and response-body read.
 * @returns The confirmed update or its failure. Insufficient input, unusable playlist data or a
 * failed channel check prevents dispatch. A rejection is failed and an unknown effect is unconfirmed.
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

  const text = buildPlaylistUpdateText(original, hasTextEdit(edits) ? edits : undefined)
  if (!text.ok) {
    const reason = text.error
    const error =
      reason === 'ambiguousTranslation' || reason === 'previousLanguageUnknown'
        ? new AppError(EN.YOUTUBE_RESPONSE_INVALID)
        : new AppError(EN.PLAYLIST_UPDATE_INPUT_INCOMPLETE, { params: { reason } })
    return { status: 'notExecuted', error }
  }

  const podcastStatus = original.status?.podcastStatus
  const status =
    privacyStatus === undefined
      ? undefined
      : { privacyStatus, ...(podcastStatus === undefined ? {} : { podcastStatus }) }
  const parts = { ...text.data, ...(status === undefined ? {} : { status }) }
  const body: PlaylistUpdateBody = { id: original.id, ...parts }
  const part = Object.keys(parts)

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

  const previousLanguage = original.snippet.defaultLanguage
  const nextLanguage = body.snippet.defaultLanguage
  // The builder uses the stored translation key when it moves that text into the original.
  const swapped =
    previousLanguage !== undefined &&
    nextLanguage !== undefined &&
    previousLanguage.toLowerCase() !== nextLanguage.toLowerCase() &&
    Object.hasOwn(original.localizations ?? {}, nextLanguage)
  const method = 'playlists.update'
  const outcome = classifyPlaylistManagementResponse(
    { method, body, edits, ...(swapped ? { swappedFromLanguage: previousLanguage } : {}) },
    response,
  )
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
