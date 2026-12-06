import { describe, expect, it } from 'vitest'

import {
  classifyPlaylistManagementResponse,
  type PlaylistUpdateBody,
} from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { caseRows } from '#test/cases/helpers'
import { classifyPlaylistManagementResponseSuite } from '#test/cases/unit/youtubeDataApi/playlists/classifyPlaylistManagementResponse'

const cases = classifyPlaylistManagementResponseSuite.cases

const minimal = {
  id: 'PL_study',
  snippet: { title: ' Study ' },
} as const satisfies PlaylistUpdateBody
const full = {
  ...minimal,
  snippet: { ...minimal.snippet, description: 'Notes\n', defaultLanguage: 'en' },
  status: { privacyStatus: 'unlisted', podcastStatus: 'disabled' },
} as const satisfies PlaylistUpdateBody
const cleared = { ...minimal, snippet: { ...minimal.snippet, description: '' } } as const
const visibilityOnly = { ...minimal, status: { privacyStatus: 'unlisted' } } as const
const japanese = { title: '講義', description: '資料' }
const previous = { title: 'Study', description: '' }
const switched = {
  ...minimal,
  snippet: { ...japanese, defaultLanguage: 'ja' },
  localizations: { en: previous },
} as const satisfies PlaylistUpdateBody
const previousTitleOnly = { ...switched, localizations: { en: { title: previous.title } } }

const remove = { method: 'playlistItems.delete' } as const
const discard = { method: 'playlists.delete' } as const
const update = { method: 'playlists.update', body: full } as const
const moveBody = {
  id: 'item-B',
  snippet: {
    playlistId: minimal.id,
    resourceId: { kind: 'youtube#video', videoId: '01234567890' },
    position: 1,
  },
} as const
const move = { method: 'playlistItems.update', body: moveBody } as const
const refusal = { error: { message: 'private provider diagnostic' } }
const itemMissing = { error: { errors: [{ reason: 'playlistItemNotFound' }] } }
const cause = new Error('private transport failure')

describe('classifyPlaylistManagementResponse', () => {
  it.each(
    caseRows(cases.deletion, {
      item: { operation: remove, outcome: 'removed' },
      playlist: { operation: discard, outcome: 'deleted' },
    } as const),
  )('$name', ({ data: { operation, outcome } }) => {
    expect(
      classifyPlaylistManagementResponse(operation, { kind: 'noContent', status: 204 }),
    ).toStrictEqual({ kind: outcome })
  })

  it.each(
    caseRows(cases.moved, {
      first: { position: 0, playlistPosition: 1 },
      second: { position: 1, playlistPosition: 2 },
      largest: { position: Number.MAX_SAFE_INTEGER - 1, playlistPosition: Number.MAX_SAFE_INTEGER },
    } as const),
  )('$name', ({ data: { position, playlistPosition } }) => {
    const body = { ...moveBody, snippet: { ...moveBody.snippet, position } }
    const returned = {
      id: moveBody.id,
      snippet: { playlistId: moveBody.snippet.playlistId, position },
    }
    expect(
      classifyPlaylistManagementResponse(
        { method: move.method, body },
        { kind: 'response', status: 200, body: returned },
      ),
    ).toStrictEqual({ kind: 'moved', playlistPosition })
  })

  it.each(
    caseRows(cases.unverifiedMove, {
      otherOccurrence: { ...moveBody, id: 'item-A' },
      otherPlaylist: { ...moveBody, snippet: { ...moveBody.snippet, playlistId: 'PL_other' } },
      otherPosition: { ...moveBody, snippet: { ...moveBody.snippet, position: 2 } },
      missingItem: { snippet: moveBody.snippet },
      missingPlaylist: { id: moveBody.id, snippet: { position: 1 } },
      missingPosition: { id: moveBody.id, snippet: { playlistId: moveBody.snippet.playlistId } },
      stringPosition: { ...moveBody, snippet: { ...moveBody.snippet, position: '1' } },
      nullBody: null,
    } as const),
  )('$name', ({ data: body }) => {
    expect(
      classifyPlaylistManagementResponse(move, { kind: 'response', status: 200, body }),
    ).toStrictEqual({
      kind: 'unconfirmed',
      method: move.method,
    })
  })

  it.each(
    caseRows(cases.invalidMovePosition, {
      negative: -1,
      fractional: 0.5,
      overflow: Number.MAX_SAFE_INTEGER,
    } as const),
  )('$name', ({ data: position }) => {
    const body = { ...moveBody, snippet: { ...moveBody.snippet, position } }
    expect(
      classifyPlaylistManagementResponse(
        { method: move.method, body },
        { kind: 'response', status: 200, body },
      ),
    ).toStrictEqual({ kind: 'unconfirmed', method: move.method })
  })

  it.each(
    caseRows(cases.updated, {
      complete: { sent: full, returned: full },
      minimal: { sent: minimal, returned: minimal },
      extraFields: {
        sent: minimal,
        returned: {
          ...minimal,
          etag: 'version',
          snippet: { ...minimal.snippet, localized: { title: 'Translated' } },
        },
      },
      cleared: { sent: cleared, returned: cleared, edits: { description: '' } },
      clearedMissing: { sent: cleared, returned: minimal, edits: { description: '' } },
      switched: {
        sent: switched,
        returned: { ...switched, localizations: { JA: japanese, EN: previous } },
        edits: { originalLanguage: 'ja' },
      },
      clearedTranslation: {
        sent: switched,
        returned: previousTitleOnly,
        edits: { originalLanguage: 'ja', targetLanguage: 'EN', description: '' },
      },
      privacyOnly: { sent: visibilityOnly, returned: { ...minimal, status: full.status } },
    } as const),
  )('$name', ({ data: { sent, returned, ...evidence } }) => {
    const result = classifyPlaylistManagementResponse(
      { method: 'playlists.update', body: sent, ...evidence },
      { kind: 'response', status: 200, body: returned },
    )

    expect(result).toStrictEqual({ kind: 'updated' })
  })

  it.each(
    caseRows(cases.unverifiedUpdate, {
      nullBody: { sent: minimal, returned: null },
      missingId: { sent: minimal, returned: { snippet: minimal.snippet } },
      differentId: { sent: minimal, returned: { ...minimal, id: 'PL_other' } },
      missingSnippet: { sent: minimal, returned: { id: minimal.id } },
      missingTitle: { sent: minimal, returned: { ...minimal, snippet: {} } },
      nullTitle: { sent: minimal, returned: { ...minimal, snippet: { title: null } } },
      trimmedTitle: { sent: minimal, returned: { ...minimal, snippet: { title: 'Study' } } },
      missingDescription: {
        sent: full,
        returned: {
          ...full,
          snippet: { ...minimal.snippet, defaultLanguage: full.snippet.defaultLanguage },
        },
      },
      changedDescription: {
        sent: full,
        returned: { ...full, snippet: { ...full.snippet, description: 'Notes' } },
      },
      clearedNull: {
        sent: cleared,
        returned: { ...minimal, snippet: { ...minimal.snippet, description: null } },
        edits: { description: '' },
      },
      uncleared: {
        sent: cleared,
        returned: { ...minimal, snippet: { ...minimal.snippet, description: 'Old notes' } },
        edits: { description: '' },
      },
      extraDescription: {
        sent: minimal,
        returned: { ...minimal, snippet: { ...minimal.snippet, description: '' } },
      },
      extraDefaultLanguage: {
        sent: minimal,
        returned: { ...minimal, snippet: { ...minimal.snippet, defaultLanguage: 'en' } },
      },
      preservedEmpty: { sent: cleared, returned: minimal },
      missingPrevious: {
        sent: switched,
        returned: { ...switched, localizations: { ja: japanese } },
      },
      staleOriginalCopy: {
        sent: switched,
        returned: { ...switched, localizations: { ...switched.localizations, ja: previous } },
      },
      duplicateLanguage: {
        sent: switched,
        returned: { ...switched, localizations: { en: previous, EN: previous } },
      },
      preservedTranslation: {
        sent: switched,
        returned: previousTitleOnly,
        edits: { originalLanguage: 'ja' },
      },
      missingLanguage: {
        sent: full,
        returned: {
          ...full,
          snippet: { ...minimal.snippet, description: full.snippet.description },
        },
      },
      changedLanguage: {
        sent: full,
        returned: { ...full, snippet: { ...full.snippet, defaultLanguage: 'fr' } },
      },
      missingStatus: { sent: visibilityOnly, returned: minimal },
      nullStatus: { sent: visibilityOnly, returned: { ...minimal, status: null } },
      differentPrivacy: {
        sent: full,
        returned: { ...full, status: { ...full.status, privacyStatus: 'public' } },
      },
      missingPrivacy: {
        sent: full,
        returned: { ...full, status: { podcastStatus: full.status.podcastStatus } },
      },
      missingPodcast: { sent: full, returned: { ...full, status: visibilityOnly.status } },
      changedPodcast: {
        sent: full,
        returned: { ...full, status: { ...full.status, podcastStatus: 'enabled' } },
      },
    } as const),
  )('$name', ({ data: { sent, returned, ...evidence } }) => {
    const result = classifyPlaylistManagementResponse(
      { method: 'playlists.update', body: sent, ...evidence },
      { kind: 'response', status: 200, body: returned },
    )

    expect(result).toStrictEqual({ kind: 'unconfirmed', method: 'playlists.update' })
  })

  it.each(
    caseRows(cases.rejected, {
      moveMissingItem: {
        operation: move,
        status: 404,
        response: { kind: 'response', status: 404, body: itemMissing },
        body: itemMissing,
      },
      moveUnreadable: {
        operation: move,
        status: 400,
        response: { kind: 'bodyError', status: 400, cause, timedOut: false },
        body: undefined,
      },
      lowerBound: {
        operation: update,
        status: 400,
        response: { kind: 'response', status: 400, body: refusal },
        body: refusal,
      },
      itemNotFound: {
        operation: remove,
        status: 404,
        response: { kind: 'response', status: 404, body: itemMissing },
        body: itemMissing,
      },
      nullBody: {
        operation: discard,
        status: 403,
        response: { kind: 'response', status: 403, body: null },
        body: null,
      },
      unreadable: {
        operation: discard,
        status: 404,
        response: { kind: 'bodyError', status: 404, cause, timedOut: false },
        body: undefined,
      },
      deadlineAfterStatus: {
        operation: update,
        status: 412,
        response: { kind: 'bodyError', status: 412, cause, timedOut: true },
        body: undefined,
      },
      upperBound: {
        operation: remove,
        status: 499,
        response: { kind: 'response', status: 499, body: refusal },
        body: refusal,
      },
    } as const),
  )('$name', ({ data: { operation, response, status, body } }) => {
    expect(classifyPlaylistManagementResponse(operation, response)).toStrictEqual({
      kind: 'rejected',
      method: operation.method,
      status,
      body,
    })
  })

  it.each(
    caseRows(cases.unconfirmed, {
      noContentMove: { operation: move, response: { kind: 'noContent', status: 204 } },
      unexpectedMoveStatus: {
        operation: move,
        response: { kind: 'response', status: 201, body: moveBody },
      },
      moveRequestTimeout: {
        operation: move,
        response: { kind: 'response', status: 408, body: refusal },
      },
      moveServerError: {
        operation: move,
        response: { kind: 'response', status: 503, body: refusal },
      },
      moveDisconnect: {
        operation: move,
        response: { kind: 'requestError', cause, timedOut: false },
      },
      noContentUpdate: { operation: update, response: { kind: 'noContent', status: 204 } },
      createdStatus: { operation: update, response: { kind: 'response', status: 201, body: full } },
      itemWithBody: { operation: remove, response: { kind: 'response', status: 200, body: {} } },
      playlistWithBody: {
        operation: discard,
        response: { kind: 'response', status: 200, body: null },
      },
      brokenSuccess: {
        operation: update,
        response: { kind: 'bodyError', status: 200, cause, timedOut: false },
      },
      expired204: {
        operation: remove,
        response: { kind: 'bodyError', status: 204, cause, timedOut: true },
      },
      redirect: { operation: discard, response: { kind: 'response', status: 307, body: {} } },
      requestTimeout: {
        operation: remove,
        response: { kind: 'response', status: 408, body: refusal },
      },
      unreadable408: {
        operation: update,
        response: { kind: 'bodyError', status: 408, cause, timedOut: false },
      },
      serverError: { operation: update, response: { kind: 'response', status: 500, body: full } },
      disconnect: {
        operation: discard,
        response: { kind: 'requestError', cause, timedOut: false },
      },
      deadline: { operation: remove, response: { kind: 'requestError', cause, timedOut: true } },
    } as const),
  )('$name', ({ data: { operation, response } }) => {
    expect(classifyPlaylistManagementResponse(operation, response)).toStrictEqual({
      kind: 'unconfirmed',
      method: operation.method,
    })
  })
})
