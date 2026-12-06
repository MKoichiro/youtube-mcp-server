import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { afterEach, assert, describe, expect, it } from 'vitest'

import { mapPlaylistManagementFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import {
  classifyPlaylistManagementResponse,
  type PlaylistManagementOperation,
} from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows } from '#test/cases/helpers'
import { classifyPlaylistManagementResponseSuite } from '#test/cases/integration/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = classifyPlaylistManagementResponseSuite.cases
const fixtures: YoutubeHttpServer[] = []
const update = {
  method: 'playlists.update',
  body: {
    id: 'PL_study',
    snippet: { title: 'Study', description: 'Lessons' },
    status: { privacyStatus: 'private' },
  },
} as const satisfies PlaylistManagementOperation
const japaneseOriginal = { title: '講義', description: '春の資料' }
const languageChange = {
  method: 'playlists.update',
  body: {
    id: update.body.id,
    snippet: { ...japaneseOriginal, defaultLanguage: 'ja' },
    localizations: { en: { title: 'Lectures', description: 'Spring notes' } },
  },
  edits: { originalLanguage: 'ja' },
} as const satisfies PlaylistManagementOperation
const move = {
  method: 'playlistItems.update',
  body: {
    id: 'item-B',
    snippet: {
      playlistId: 'PL_study',
      resourceId: { kind: 'youtube#video', videoId: '01234567890' },
      position: 1,
    },
  },
} as const satisfies PlaylistManagementOperation
const movedItem = { id: 'item-B', snippet: { playlistId: 'PL_study', position: 1 } }
const uncertainMove = { kind: 'unconfirmed', method: move.method }
const uncertainMoveError = {
  code: 3304,
  params: { target: 'the moved playlist item' },
  message:
    'The move may have taken effect. Use list-playlist-items to check the current position of the same playlistItemId before deciding whether to try again.',
}
const missingMoveItem = {
  error: {
    details: [
      {
        '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
        domain: 'googleapis.com',
        reason: 'playlistItemNotFound',
      },
    ],
  },
}
const moveRefusal = { error: { errors: [{ reason: 'manualSortRequired' }] } }
const unconfirmed = { kind: 'unconfirmed', method: update.method }
const unconfirmedError = { code: 3304, params: { target: 'the target playlist' } }
const refusal = { error: { errors: [{ reason: 'invalidPlaylistSnippet' }] } }
const missingTitle = { error: { errors: [{ reason: 'playlistTitleRequired' }] } }
const conflict = { error: { code: 412 } }
const itemDeletion = {
  method: 'playlistItems.delete',
  id: 'item-A',
  path: '/youtube/v3/playlistItems',
} as const
const playlistDeletion = {
  method: 'playlists.delete',
  id: 'PL_study',
  path: '/youtube/v3/playlists',
} as const

/**
 * Points the SDK and its OAuth client at a local HTTP server for one response.
 *
 * @param status - HTTP status observed by the SDK.
 * @param body - Response text, omitted for a response without a body.
 * @returns The SDK client, the server and the request bodies received by the server.
 */
const startFixture = async (status: number, body?: string) => {
  const requestBodies: string[] = []
  const server = await createYoutubeHttpServer((request, response) => {
    request.setEncoding('utf8')
    let received = ''
    request.on('data', (chunk: string) => {
      received += chunk
    })
    request.once('end', () => {
      requestBodies.push(received)
      response.statusCode = status
      if (body !== undefined) {
        response.setHeader('content-type', 'application/json')
      }
      response.end(body)
    })
  })
  fixtures.push(server)
  const auth = new OAuth2Client({
    credentials: { access_token: 'test-access-token' },
    useAuthRequestParameters: false,
  })
  return {
    server,
    requestBodies,
    client: youtube({ version: 'v3', auth, rootUrl: server.rootUrl }),
  }
}

/**
 * Sends the specified deletion through the SDK and checks the single DELETE received by the server.
 *
 * @param target - SDK method, selected resource ID and expected endpoint path.
 * @param status - HTTP status to send from the local endpoint.
 * @param body - Response text, omitted for an HTTP 204 response.
 * @returns The classifier's outcome for the observed SDK response.
 */
const classifyDeletion = async (
  target: typeof itemDeletion | typeof playlistDeletion,
  status: number,
  body?: string,
) => {
  const { server, client } = await startFixture(status, body)
  const { method, id, path } = target
  const response = await sendYoutubeApiRequest((options) => {
    const writeOptions = { ...options, redirect: 'error' as const }
    return method === 'playlistItems.delete'
      ? client.playlistItems.delete({ id }, writeOptions)
      : client.playlists.delete({ id }, writeOptions)
  })
  expect(
    server.requests.map((request) => [
      request.method,
      request.url.pathname,
      request.url.searchParams.get('id'),
    ]),
  ).toEqual([['DELETE', path, id]])
  return classifyPlaylistManagementResponse({ method }, response)
}

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((server) => server.close()))
})

describe('playlist management HTTP responses', () => {
  it.each(
    caseRows(cases.deletion, {
      item: { target: itemDeletion, kind: 'removed' },
      playlist: { target: playlistDeletion, kind: 'deleted' },
    }),
  )('$name', async ({ data: { target, kind } }) => {
    expect(await classifyDeletion(target, 204)).toStrictEqual({ kind })
  })

  it.each(
    caseRows(cases.deletionRejected, {
      playlist: {
        target: playlistDeletion,
        reasons: ['playlistNotFound'],
        scope: 'operation',
        error: {
          code: 3305,
          params: { reason: 'YouTube could not find the playlist when deletion was requested' },
        },
      },
      item: {
        target: itemDeletion,
        reasons: ['playlistItemNotFound'],
        scope: 'item',
        error: { code: 3306 },
      },
      mixed: {
        target: itemDeletion,
        reasons: ['playlistItemNotFound', 'anotherReason'],
        scope: 'operation',
        error: { code: 3003, params: { httpStatus: 404 } },
      },
    }),
  )('$name', async ({ data: { target, reasons, scope, error } }) => {
    const body = { error: { errors: reasons.map((reason) => ({ reason })) } }
    const outcome = await classifyDeletion(target, 404, JSON.stringify(body))
    assert(outcome.kind === 'rejected')
    expect(outcome).toStrictEqual({ kind: 'rejected', method: target.method, status: 404, body })
    expect(mapPlaylistManagementFailure(outcome)).toMatchObject({ scope, error })
  })

  it.each(
    caseRows(cases.update, {
      confirmed: {
        status: 200,
        body: JSON.stringify(update.body),
        expected: { kind: 'updated' },
        error: undefined,
      },
      previousLanguageRetained: {
        operation: languageChange,
        status: 200,
        body: JSON.stringify({
          ...languageChange.body,
          localizations: { ja: japaneseOriginal, ...languageChange.body.localizations },
        }),
        expected: { kind: 'updated' },
        error: undefined,
      },
      previousLanguageMissing: {
        operation: languageChange,
        status: 200,
        body: JSON.stringify({ ...languageChange.body, localizations: { ja: japaneseOriginal } }),
        expected: unconfirmed,
        error: unconfirmedError,
      },
      mismatch: {
        status: 200,
        body: JSON.stringify({ ...update.body, status: { privacyStatus: 'public' } }),
        expected: unconfirmed,
        error: unconfirmedError,
      },
      noContent: { status: 204, body: undefined, expected: unconfirmed, error: unconfirmedError },
      malformedSuccess: { status: 200, body: '{', expected: unconfirmed, error: unconfirmedError },
      rejected: {
        status: 400,
        body: JSON.stringify(refusal),
        expected: { kind: 'rejected', method: update.method, status: 400, body: refusal },
        error: { code: 3307, params: { reason: 'YouTube rejected the playlist details' } },
      },
      titleRequired: {
        status: 400,
        body: JSON.stringify(missingTitle),
        expected: { kind: 'rejected', method: update.method, status: 400, body: missingTitle },
        error: { code: 3307, params: { reason: 'YouTube requires a playlist title' } },
      },
      malformedRejection: {
        status: 400,
        body: '{',
        expected: { kind: 'rejected', method: update.method, status: 400, body: undefined },
        error: { code: 3003, params: { httpStatus: 400 } },
      },
      conflict: {
        status: 412,
        body: JSON.stringify(conflict),
        expected: { kind: 'rejected', method: update.method, status: 412, body: conflict },
        error: { code: 3308 },
      },
      malformedConflict: {
        status: 412,
        body: '{',
        expected: { kind: 'rejected', method: update.method, status: 412, body: undefined },
        error: { code: 3308 },
      },
    }),
  )('$name', async ({ data }) => {
    const { status, body, expected, error } = data
    const operation = 'operation' in data ? data.operation : update
    const part =
      'localizations' in operation.body ? ['snippet', 'localizations'] : ['snippet', 'status']
    const { server, requestBodies, client } = await startFixture(status, body)
    const response = await sendYoutubeApiRequest((options) =>
      client.playlists.update(
        { part, requestBody: operation.body },
        { ...options, redirect: 'error' },
      ),
    )

    expect(response).toMatchObject({ status })
    const outcome = classifyPlaylistManagementResponse(operation, response)
    expect(outcome).toStrictEqual(expected)
    if (error !== undefined) {
      assert(outcome.kind === 'rejected' || outcome.kind === 'unconfirmed')
      expect(mapPlaylistManagementFailure(outcome)).toMatchObject({ scope: 'operation', error })
    }
    expect(
      server.requests.map(({ method, url }) => [
        method,
        url.pathname,
        url.searchParams.getAll('part'),
      ]),
    ).toStrictEqual([['PUT', '/youtube/v3/playlists', part]])
    expect(requestBodies.map((received): unknown => JSON.parse(received))).toStrictEqual([
      operation.body,
    ])
  })

  it.each(
    caseRows(cases.move, {
      matching: {
        status: 200,
        body: JSON.stringify(movedItem),
        expected: { kind: 'moved', playlistPosition: 2 },
        error: undefined,
      },
      differentItem: {
        status: 200,
        body: JSON.stringify({ ...move.body, id: 'item-A' }),
        expected: uncertainMove,
        error: uncertainMoveError,
      },
      differentPlaylist: {
        status: 200,
        body: JSON.stringify({
          ...movedItem,
          snippet: { ...movedItem.snippet, playlistId: 'PL_other' },
        }),
        expected: uncertainMove,
        error: uncertainMoveError,
      },
      differentPosition: {
        status: 200,
        body: JSON.stringify({ ...movedItem, snippet: { ...movedItem.snippet, position: 0 } }),
        expected: uncertainMove,
        error: uncertainMoveError,
      },
      noContent: {
        status: 204,
        body: undefined,
        expected: uncertainMove,
        error: uncertainMoveError,
      },
      malformedSuccess: {
        status: 200,
        body: '{',
        expected: uncertainMove,
        error: uncertainMoveError,
      },
      rejected: {
        status: 400,
        body: JSON.stringify(moveRefusal),
        expected: { kind: 'rejected', method: move.method, status: 400, body: moveRefusal },
        error: {
          code: 3310,
          params: { reason: 'manualSortRequired' },
          message:
            'YouTube requires manual ordering for this move. Set the playlist to manual order on YouTube before moving the item.',
        },
      },
      missingItem: {
        status: 404,
        body: JSON.stringify(missingMoveItem),
        expected: { kind: 'rejected', method: move.method, status: 404, body: missingMoveItem },
        error: {
          code: 3310,
          params: { reason: 'playlistItemNotFound' },
          message:
            'YouTube could not find the playlist item when the move was requested. Use list-playlist-items to check the playlistItemId.',
        },
      },
      malformedRejection: {
        status: 400,
        body: '{',
        expected: { kind: 'rejected', method: move.method, status: 400, body: undefined },
        error: { code: 3003, params: { httpStatus: 400 } },
      },
      requestTimeout: {
        status: 408,
        body: JSON.stringify(moveRefusal),
        expected: uncertainMove,
        error: uncertainMoveError,
      },
      serverFailure: {
        status: 503,
        body: JSON.stringify(movedItem),
        expected: uncertainMove,
        error: uncertainMoveError,
      },
    }),
  )('$name', async ({ data: { status, body, expected, error } }) => {
    const { server, requestBodies, client } = await startFixture(status, body)
    const response = await sendYoutubeApiRequest((options) =>
      client.playlistItems.update(
        { part: ['snippet'], requestBody: move.body },
        { ...options, redirect: 'error' },
      ),
    )

    const outcome = classifyPlaylistManagementResponse(move, response)
    expect(outcome).toStrictEqual(expected)
    if (error !== undefined) {
      assert(outcome.kind === 'rejected' || outcome.kind === 'unconfirmed')
      expect(mapPlaylistManagementFailure(outcome)).toMatchObject({ scope: 'operation', error })
    }
    expect(
      server.requests.map(({ method, url }) => [
        method,
        url.pathname,
        url.searchParams.getAll('part'),
      ]),
    ).toStrictEqual([['PUT', '/youtube/v3/playlistItems', ['snippet']]])
    expect(requestBodies.map((received): unknown => JSON.parse(received))).toStrictEqual([
      move.body,
    ])
  })
})
