import type { CaseSuite } from '#test/cases/types'

/** Check the selected channel's deletion request and the result of each HTTP response. */
export const deletePlaylistSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/deletePlaylist.test.ts',
  cases: {
    deleted: {
      id: 'integration.deletePlaylist.deleted',
      title: 'confirms deletion of the target playlist without sending a body',
      condition: 'The loopback endpoint receives the playlist ID and returns HTTP 204.',
      expectedResult:
        'Returns deleted after exactly one OAuth DELETE with id as the only parameter, no body and no If-Match header.',
    },
    rejected: {
      id: 'integration.deletePlaylist.rejected',
      title: 'maps a rejection after dispatch',
      condition: 'YouTube rejects the deletion and returns an error reason.',
      expectedResult:
        'Returns failed after one DELETE using the original authorization, without refreshing the token.',
      patterns: {
        missing: {
          label: 'missing playlist',
          condition: 'HTTP 404 with playlistNotFound.',
          expectedResult: 'Returns 3305 with a message identifying the deletion request.',
        },
        forbidden: {
          label: 'forbidden playlist',
          condition: 'HTTP 403 with playlistForbidden.',
          expectedResult: 'Returns 3305 with a message identifying the denied playlist operation.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 with quotaExceeded.',
          expectedResult: 'Returns 3007.',
        },
        unauthorized: {
          label: 'token rejected',
          condition: 'HTTP 401 with unauthorized.',
          expectedResult: 'Returns 3003.',
        },
      },
    },
    unconfirmed: {
      id: 'integration.deletePlaylist.unconfirmed',
      title: 'keeps the deletion outcome unconfirmed without another request',
      condition:
        'The endpoint replies to the deletion without confirming that the playlist was removed.',
      expectedResult:
        'Returns unconfirmed with error 3304 and guidance to check the playlists after one DELETE.',
      patterns: {
        unexpected: {
          label: 'unexpected success',
          condition: 'The endpoint replies with 200 and an empty JSON object.',
        },
        timeout: { label: 'request timeout', condition: 'The endpoint replies with 408.' },
        unavailable: { label: 'backend unavailable', condition: 'The endpoint replies with 503.' },
      },
    },
    disconnected: {
      id: 'integration.deletePlaylist.disconnected',
      title: 'does not resend after a lost connection',
      condition:
        'The endpoint receives the complete DELETE and closes the socket before sending headers.',
      expectedResult: 'Returns unconfirmed with error 3304 after one DELETE.',
    },
    redirect: {
      id: 'integration.deletePlaylist.redirect',
      title: 'does not send the deletion to a redirect destination',
      condition:
        'A second loopback endpoint would confirm the deletion if the SDK followed the redirect.',
      expectedResult:
        'Returns unconfirmed with error 3304. The original endpoint receives one DELETE and the destination receives no request.',
      patterns: {
        temporary: { label: 'temporary redirect', condition: 'The origin returns HTTP 307.' },
        permanent: { label: 'permanent redirect', condition: 'The origin returns HTTP 308.' },
      },
    },
    aborted: {
      id: 'integration.deletePlaylist.aborted',
      title: 'propagates caller cancellation after dispatch',
      condition:
        'The caller aborts after the endpoint has received the complete DELETE and before a response is sent.',
      expectedResult:
        'The deletion rejects with the original cancellation reason after one request.',
    },
  },
} as const satisfies CaseSuite
