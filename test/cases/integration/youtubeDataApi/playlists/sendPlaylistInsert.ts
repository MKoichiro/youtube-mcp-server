import type { CaseSuite } from '#test/cases/types'

const methods = {
  playlist: { label: 'playlist creation', condition: 'The request uses playlists.insert.' },
  item: { label: 'video addition', condition: 'The request uses playlistItems.insert.' },
} as const

/** Count HTTP requests received from the real SDK for each playlist write method. */
export const playlistInsertHttpSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/sendPlaylistInsert.test.ts',
  cases: {
    channelChanged: {
      id: 'integration.playlistInsertHttp.channelChanged',
      title: 'stops before sending when the channel check fails',
      condition: 'The selected channel changes before dispatch.',
      expectedResult:
        'Returns notExecuted with the original error. The server receives no request.',
      patterns: methods,
    },
    cancelledBeforeDispatch: {
      id: 'integration.playlistInsertHttp.cancelledBeforeDispatch',
      title: 'does not send an already cancelled insert',
      condition: 'The caller aborts before the channel check.',
      expectedResult: 'Rejects with the caller reason. The server receives no request.',
      patterns: methods,
    },
    unauthorized: {
      id: 'integration.playlistInsertHttp.unauthorized',
      title: 'does not replay a POST rejected with HTTP 401',
      condition: 'The endpoint returns HTTP 401 and the OAuth client can refresh locally.',
      expectedResult: 'Returns a confirmed 401 rejection after one POST and no token refresh.',
      patterns: methods,
    },
    forbidden: {
      id: 'integration.playlistInsertHttp.forbidden',
      title: 'does not replay a POST rejected with HTTP 403',
      condition: 'The endpoint returns HTTP 403 and the OAuth client can refresh locally.',
      expectedResult: 'Returns a confirmed 403 rejection after one POST and no token refresh.',
      patterns: methods,
    },
    noContent: {
      id: 'integration.playlistInsertHttp.noContent',
      title: 'reports an unconfirmed insert after HTTP 204',
      condition: 'The local endpoint returns HTTP 204 to the insert request.',
      expectedResult:
        'Returns unconfirmed for the requested method with public error 3304 after one POST to its endpoint.',
      patterns: methods,
    },
    disconnected: {
      id: 'integration.playlistInsertHttp.disconnected',
      title: 'does not retry after the endpoint receives the POST and disconnects',
      condition:
        'The HTTP server receives the request and destroys its socket before sending headers.',
      expectedResult: 'Returns unconfirmed and the server records exactly one POST.',
      patterns: methods,
    },
    unavailable: {
      id: 'integration.playlistInsertHttp.unavailable',
      title: 'does not retry a write after HTTP 503',
      condition: 'The server receives the request and returns HTTP 503.',
      expectedResult: 'Returns unconfirmed and the server records exactly one POST.',
      patterns: methods,
    },
    temporaryRedirect: {
      id: 'integration.playlistInsertHttp.temporaryRedirect',
      title: 'does not forward a POST on HTTP 307',
      condition: 'The endpoint responds with a temporary redirect to a second local HTTP server.',
      expectedResult:
        'Returns unconfirmed. The origin receives one POST and the destination receives no requests.',
      patterns: methods,
    },
    permanentRedirect: {
      id: 'integration.playlistInsertHttp.permanentRedirect',
      title: 'does not forward a POST on HTTP 308',
      condition: 'The endpoint responds with a permanent redirect to a second local HTTP server.',
      expectedResult:
        'Returns unconfirmed. The origin receives one POST and the destination receives no requests.',
      patterns: methods,
    },
  },
} as const satisfies CaseSuite
