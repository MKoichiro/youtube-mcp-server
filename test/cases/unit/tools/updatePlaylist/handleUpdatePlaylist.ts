import type { CaseSuite } from '#test/cases/types'

/** Verify the ordering of playlist update operations and their public results. */
export const handleUpdatePlaylistSuite = {
  testFile: 'test/unit/tools/updatePlaylist/handleUpdatePlaylist.test.ts',
  cases: {
    updated: {
      id: 'unit.handleUpdatePlaylist.updated',
      title: 'uses the original channel for a single update',
      condition: 'Authorization, the ownership check, the original lookup and the update succeed.',
      expectedResult:
        'Checks write access and ownership before reading, then passes the original values and supplied edits to the update on the same channel. Returns the normalized ID, status updated and a null error.',
      patterns: {
        clear: {
          label: 'clear by URL',
          condition:
            'The URL identifies the target and the empty description requests a clear without reading status.',
        },
        originalLanguage: {
          label: 'set the original language alone',
          condition: 'Only the original language is supplied with non-canonical letter case.',
        },
        originalText: {
          label: 'edit both original text fields',
          condition: 'A title and description are provided without a target language.',
        },
        translatedTitle: {
          label: 'edit a translated title',
          condition: 'A target language and title are supplied with no description.',
        },
        translatedClear: {
          label: 'clear a translated description while assigning the original language',
          condition:
            'Both language tags and an empty description are supplied without a title or visibility.',
        },
        translatedText: {
          label: 'edit both translated text fields and visibility',
          condition:
            'The target language, title, description and visibility require the lookup to include status.',
        },
        visibility: {
          label: 'change visibility by ID',
          condition:
            'The raw ID is supplied with a title and visibility edit that requires original status data.',
        },
      },
    },
    invalidReference: {
      id: 'unit.handleUpdatePlaylist.invalidReference',
      title: 'returns an input error without a body before requesting access',
      condition: 'The supplied reference cannot be normalized to a playlist ID.',
      expectedResult:
        'Returns error 2007 without data or any authorization, ownership, lookup or update calls.',
    },
    preparationFailure: {
      id: 'unit.handleUpdatePlaylist.preparationFailure',
      title: 'reports a failure before dispatch with the normalized ID',
      condition: 'A preparation dependency returns an application error.',
      expectedResult:
        'Stops at the failed step and skips the update. Returns the same error instance and a notExecuted body with the normalized ID and only the public code and message.',
      patterns: {
        authorization: {
          label: 'authorization denied',
          condition: 'The selected channel lacks write permission.',
        },
        ownership: {
          label: 'ownership not confirmed',
          condition: 'The target is absent from the owned playlists.',
        },
        lookup: {
          label: 'original unavailable',
          condition: 'The original playlist response is invalid.',
        },
      },
    },
    updateFailure: {
      id: 'unit.handleUpdatePlaylist.updateFailure',
      title: 'preserves the update status and the original application error',
      condition: 'The update dependency returns an unsuccessful outcome.',
      expectedResult:
        'Returns the reported status and normalized ID with only the public error details, retaining the same application error for the runner. Makes one lookup and one update call.',
      patterns: {
        notExecuted: {
          label: 'channel changed',
          condition: 'The selection changes before dispatch.',
        },
        failed: {
          label: 'version conflict',
          condition: 'The resource version changed before the write.',
        },
        unconfirmed: {
          label: 'unknown effect',
          condition: 'The effect of the sent request is unknown.',
        },
      },
    },
    cancelled: {
      id: 'unit.handleUpdatePlaylist.cancelled',
      title: 'gives cancellation precedence over the dependency outcome',
      condition: 'The request signal is aborted.',
      expectedResult:
        'Rejects with the original cancellation reason and starts no further operation.',
      patterns: {
        before: {
          label: 'before authorization',
          condition: 'The signal was aborted before entry.',
        },
        authorization: {
          label: 'after authorization',
          condition: 'Authorization reports a failure as the request is cancelled.',
        },
        ownership: {
          label: 'after ownership',
          condition: 'The ownership check reports a failure as the request is cancelled.',
        },
        lookup: {
          label: 'after lookup',
          condition: 'The lookup returns original values as the request is cancelled.',
        },
        update: {
          label: 'after update',
          condition: 'The update reports success as the request is cancelled.',
        },
      },
    },
    unexpected: {
      id: 'unit.handleUpdatePlaylist.unexpected',
      title: 'propagates an unexpected exception',
      condition: 'A dependency unexpectedly rejects its promise.',
      expectedResult: 'Rejects with that same exception and starts no further update.',
      patterns: {
        authorization: { label: 'authorization', condition: 'The provider throws.' },
        ownership: { label: 'ownership', condition: 'The ownership check throws.' },
        lookup: { label: 'lookup', condition: 'The original lookup throws.' },
        update: { label: 'update', condition: 'The update throws.' },
      },
    },
  },
} as const satisfies CaseSuite
