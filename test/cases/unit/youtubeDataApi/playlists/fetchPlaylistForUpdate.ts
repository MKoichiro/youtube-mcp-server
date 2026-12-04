import type { CaseSuite } from '#test/cases/types'

/** Verify the read of original values for a conditional playlist update. */
export const fetchPlaylistForUpdateSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchPlaylistForUpdate.test.ts',
  cases: {
    original: {
      id: 'unit.fetchPlaylistForUpdate.original',
      title: 'returns the original playlist values and resource tag',
      condition: 'The selected channel can read the owned playlist by ID.',
      expectedResult:
        'Uses the OAuth listing context and returns the original text, translations, and resource tag for the requested playlist.',
      patterns: {
        snippet: {
          label: 'without status',
          condition: 'The update leaves the visibility unchanged.',
        },
        withStatus: {
          label: 'with status',
          condition: 'The update changes visibility and needs the existing podcast setting.',
        },
      },
    },
    absent: {
      id: 'unit.fetchPlaylistForUpdate.absent',
      title: 'reports an empty lookup before dispatching an update',
      condition: 'The lookup returns a valid empty list after ownership was confirmed.',
      expectedResult:
        'Returns error 3305 with the reason for absence when reading current settings.',
    },
    invalid: {
      id: 'unit.fetchPlaylistForUpdate.invalid',
      title: 'preserves the error from the response parser',
      condition: 'The list contains a playlist with a different ID from the requested target.',
      expectedResult:
        'Returns the original parser failure with code 3006 and the invalid field path.',
    },
    readFailure: {
      id: 'unit.fetchPlaylistForUpdate.readFailure',
      title: 'preserves an unsuccessful lookup',
      condition: 'The listing request fails with HTTP 404.',
      expectedResult: 'Returns the original failure without calling the response parser.',
    },
    preAborted: {
      id: 'unit.fetchPlaylistForUpdate.preAborted',
      title: 'preserves cancellation before the lookup',
      condition: 'The signal is already aborted when the read starts.',
      expectedResult:
        'Rejects with the original reason before calling the request or response parser.',
    },
    cancelled: {
      id: 'unit.fetchPlaylistForUpdate.cancelled',
      title: 'propagates cancellation when the lookup finishes',
      condition: 'The caller cancels after starting the request and before its result is consumed.',
      expectedResult: 'Rejects with the original reason without parsing or returning the response.',
      patterns: {
        success: {
          label: 'successful request',
          condition: 'The request resolves with an empty list.',
        },
        failure: {
          label: 'failed request',
          condition: 'The request resolves with a network failure.',
        },
      },
    },
  },
} as const satisfies CaseSuite
