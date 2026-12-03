import type { CaseSuite } from '#test/cases/types'

/** Verify the conditional playlist update through the OAuth SDK and its HTTP transport. */
export const updatePlaylistSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/updatePlaylist.test.ts',
  cases: {
    write: {
      id: 'integration.updatePlaylist.write',
      title: 'sends one conditional update for the selected playlist',
      condition: 'The SDK receives a successful response for the submitted edits.',
      expectedResult:
        'One PUT uses the original OAuth credentials and quoted resource tag, and matching values confirm the update.',
      patterns: {
        rename: {
          label: 'new title',
          condition: 'Only the title changes, preserving the description and language.',
        },
        clear: {
          label: 'clear description',
          condition: 'An empty description is sent and the response omits the cleared field.',
        },
        visibility: {
          label: 'new visibility',
          condition: 'The existing podcast setting is enabled and visibility changes to unlisted.',
        },
        missing: {
          label: 'absent optional values',
          condition:
            'The title and visibility change on a playlist without a description, default language or podcast setting.',
        },
      },
    },
    rejection: {
      id: 'integration.updatePlaylist.rejection',
      title: 'reports the rejection after one conditional update',
      condition: 'YouTube rejects the submitted update.',
      expectedResult: 'Reports failed with the mapped error and makes no further request.',
      patterns: {
        stale: {
          label: 'stale resource tag',
          condition: 'YouTube returns 412 for the original version.',
          expectedResult:
            'Returns conflict 3308 without reading the playlist again or sending another update.',
        },
        details: {
          label: 'invalid details',
          condition: 'YouTube returns invalidPlaylistSnippet and HTTP 400.',
          expectedResult: 'Returns error 3307.',
        },
        title: {
          label: 'title required',
          condition: 'YouTube returns playlistTitleRequired and HTTP 400.',
          expectedResult: 'Returns error 3307.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'YouTube returns quotaExceeded and HTTP 403.',
          expectedResult: 'Returns quota error 3007.',
        },
      },
    },
    unconfirmed: {
      id: 'integration.updatePlaylist.unconfirmed',
      title: 'reports an unconfirmed update after one submission',
      condition: 'The response does not confirm the requested changes.',
      expectedResult: 'Reports unconfirmed with error 3304 after one conditional PUT.',
      patterns: {
        differentId: {
          label: 'different ID',
          condition: 'The response contains another playlist ID.',
        },
        differentDescription: {
          label: 'different description',
          condition: 'The response contains a description that differs from the preserved value.',
        },
        noContent: {
          label: 'no content',
          condition: 'The response has status 204 without a resource.',
        },
        invalidJson: {
          label: 'invalid JSON',
          condition: 'The response has status 200 with incomplete JSON.',
        },
        server: { label: 'server error', condition: 'The server replies with HTTP 503.' },
      },
    },
    disconnect: {
      id: 'integration.updatePlaylist.disconnect',
      title: 'reports an interrupted transport after dispatch',
      condition: 'The connection fails after the SDK hands the update to the transport.',
      expectedResult: 'Reports unconfirmed with error 3304 after one conditional PUT.',
    },
  },
} as const satisfies CaseSuite
