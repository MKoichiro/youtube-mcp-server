import type { CaseSuite } from '#test/cases/types'

/** Verify one confirmed playlist insert and its internal outcome. */
export const sendPlaylistInsertSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/sendPlaylistInsert.test.ts',
  cases: {
    inserted: {
      id: 'unit.sendPlaylistInsert.inserted',
      title: 'uses the active channel client once and returns the inserted resource ID',
      condition:
        'The channel check succeeds and the chosen insert method returns HTTP 201 with an ID.',
      expectedResult:
        'Calls only the matching SDK method with its parts and original body, disables retries and redirects, and returns only the ID.',
      patterns: {
        playlist: {
          label: 'playlist creation',
          condition: 'The response identifies the new playlist.',
        },
        item: {
          label: 'video addition',
          condition: 'The response supplies an opaque playlist item ID.',
        },
      },
    },
    notExecuted: {
      id: 'unit.sendPlaylistInsert.notExecuted',
      title: 'preserves the channel check error before dispatch',
      condition: 'The channel check reports a locked store.',
      expectedResult: 'Returns notExecuted with the original error and calls neither SDK method.',
    },
    preCancelled: {
      id: 'unit.sendPlaylistInsert.preCancelled',
      title: 'skips the channel check and insert when already cancelled',
      condition: 'The client signal is aborted before checking the channel.',
      expectedResult:
        'Rejects with the client reason without checking the channel or sending an insert.',
    },
    cancelledAtCheck: {
      id: 'unit.sendPlaylistInsert.cancelledAtCheck',
      title: 'prefers cancellation at the end of the channel check',
      condition: 'The client cancels while the check is resolving.',
      expectedResult: 'Rejects with the original reason and calls neither insert method.',
      patterns: {
        confirmed: { label: 'channel confirmed', condition: 'The channel check succeeds.' },
        failed: {
          label: 'channel check failed',
          condition: 'The check returns an application error.',
        },
      },
    },
    rejected: {
      id: 'unit.sendPlaylistInsert.rejected',
      title: 'keeps the method and status of a definite refusal',
      condition: 'The insert returns a 4xx response other than HTTP 408.',
      expectedResult:
        'Returns rejected with the method, status and parsed body, or an explicit undefined body if it could not be parsed.',
      patterns: {
        creation: {
          label: 'creation refused',
          condition: 'The server rejects playlist creation and supplies details in JSON.',
        },
        addition: {
          label: 'addition refused',
          condition: 'The server rejects a playlist item and supplies details in JSON.',
        },
        broken: {
          label: 'broken error body',
          condition: 'The server supplies an invalid JSON error body.',
        },
      },
    },
    unconfirmed: {
      id: 'unit.sendPlaylistInsert.unconfirmed',
      title: 'reports an unconfirmed write when the response cannot establish the result',
      condition: 'The selected insert method returns a response.',
      expectedResult:
        'Returns only the unconfirmed outcome and operation name. The SDK method is called once.',
      patterns: {
        timeout: {
          label: 'HTTP request timeout',
          condition: 'The API returns HTTP 408 with a JSON error.',
        },
        serverError: {
          label: 'server error',
          condition: 'The API returns HTTP 503 with a JSON error.',
        },
        redirect: {
          label: 'redirect response',
          condition: 'The response carries HTTP 307 and an otherwise usable ID.',
        },
        broken: {
          label: 'unreadable success body',
          condition: 'The successful response contains invalid JSON.',
        },
        missing: { label: 'missing ID', condition: 'The success body does not contain an ID.' },
        invalidType: {
          label: 'non-string ID',
          condition: 'The success body contains a numeric ID.',
        },
        empty: { label: 'empty item ID', condition: 'The success body contains an empty item ID.' },
        invalidPlaylist: {
          label: 'invalid playlist ID',
          condition: 'The new playlist ID contains a slash.',
        },
      },
    },
    requestError: {
      id: 'unit.sendPlaylistInsert.requestError',
      title: 'reports an unconfirmed result after a transport failure',
      condition: 'The selected insert method rejects before the SDK provides a response.',
      expectedResult:
        'Returns only the unconfirmed outcome and operation name, without sending again.',
      patterns: {
        disconnect: {
          label: 'SDK failure',
          condition: 'The SDK request rejects while the deadline is active.',
        },
        deadline: {
          label: 'request deadline',
          condition: 'The request deadline expires before the SDK rejects.',
        },
      },
    },
    cancelledInFlight: {
      id: 'unit.sendPlaylistInsert.cancelledInFlight',
      title: 'propagates cancellation after the insert has been dispatched',
      condition: 'The SDK starts the insert and the client cancels it.',
      expectedResult: 'Rejects with the exact client reason and makes a single insert attempt.',
    },
    setupError: {
      id: 'unit.sendPlaylistInsert.setupError',
      title: 'propagates an unexpected deadline setup error',
      condition: 'The channel check succeeds and constructing the request deadline throws.',
      expectedResult: 'Rejects with the original exception before calling either SDK method.',
    },
  },
} as const satisfies CaseSuite
