import type { CaseSuite } from '#test/cases/types'

/** Verify update preparation, channel confirmation, dispatch and cancellation. */
export const updatePlaylistSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/updatePlaylist.test.ts',
  cases: {
    dispatch: {
      id: 'unit.updatePlaylist.dispatch',
      title: 'waits for channel confirmation and forwards a single dispatch',
      condition:
        'The channel check completes later. The transport supplies headers including an older If-Match value.',
      expectedResult:
        'Sends an update once on the original client with the resource tag and other supplied options. Keeps the original headers and passes both the submitted body and the requested edits to the classifier.',
    },
    mergeValues: {
      id: 'unit.updatePlaylist.mergeValues',
      title: 'combines requested edits with the original resource',
      condition: 'The user changes one or more fields on an owned playlist.',
      expectedResult:
        'Passes the merged body and the requested edits to response validation so it can identify an explicit clear.',
      patterns: {
        originalEmpty: {
          label: 'preserve the empty description',
          condition:
            'A rename preserves the empty description and default language while omitting the status part.',
        },
        clear: {
          label: 'clear the description',
          condition:
            'An empty string clears the old text, and a visibility change preserves the absence of a podcast setting.',
        },
        preservePodcast: {
          label: 'keep the podcast setting',
          condition:
            'Changing visibility and supplying multiline text preserves the original podcast setting.',
        },
      },
    },
    absentDescription: {
      id: 'unit.updatePlaylist.absentDescription',
      title: 'uses the requested edits to interpret an omitted response description',
      condition:
        'The original description is empty. The response confirms the new title but omits the description.',
      expectedResult:
        'Dispatches once and distinguishes a requested clear from preserving an empty description.',
      patterns: {
        explicitClear: {
          label: 'rename with an explicit clear',
          condition: 'The caller requests the new title and an empty description.',
          expectedResult: 'Returns updated.',
        },
        preserved: {
          label: 'rename without changing the description',
          condition: 'The caller requests only the new title.',
          expectedResult: 'Returns unconfirmed with error 3304.',
        },
      },
    },
    preparationFailure: {
      id: 'unit.updatePlaylist.preparationFailure',
      title: 'stops before channel confirmation and dispatch when text cannot be prepared',
      condition: 'The requested edit cannot be applied to the retrieved playlist text.',
      expectedResult:
        'Returns notExecuted with the stated error. Neither the channel check nor the update request runs.',
      patterns: {
        firstTranslation: {
          label: 'first translation without an original language',
          condition: 'Adding the first translation requires an original language.',
          expectedResult:
            'Stops before confirmation and dispatch with error 3309 and reason originalLanguageRequired.',
        },
        newTranslation: {
          label: 'new translation without a title',
          condition: 'Only a description is supplied for a new translation.',
          expectedResult:
            'Stops before confirmation and dispatch with error 3309 and reason translationTitleRequired.',
        },
        promotionWithoutTitle: {
          label: 'new original without a title',
          condition:
            'A translation with only a description is promoted without a replacement title.',
          expectedResult:
            'Stops before confirmation and dispatch with error 3309 and reason originalTitleRequired.',
        },
        ambiguousTranslation: {
          label: 'ambiguous saved language keys',
          condition: 'Two retrieved keys match the requested translation after case folding.',
          expectedResult:
            'Stops before confirmation and dispatch with error 3006 and no parameters.',
        },
        previousLanguageUnknown: {
          label: 'unknown previous original language',
          condition:
            'A saved translation is promoted on a playlist without a known original language.',
          expectedResult:
            'Stops before confirmation and dispatch with error 3006 and no parameters.',
        },
      },
    },
    missingStatus: {
      id: 'unit.updatePlaylist.missingStatus',
      title: 'stops a visibility edit without original status data',
      condition: 'The user edits visibility after the original lookup returned only the snippet.',
      expectedResult:
        'Returns notExecuted with error 3006 before selection confirmation or dispatch.',
    },
    channelFailure: {
      id: 'unit.updatePlaylist.channelFailure',
      title: 'preserves the error from the channel check',
      condition: 'The selected channel cannot be confirmed.',
      expectedResult: 'Returns notExecuted with the original error instance and sends no update.',
      patterns: {
        changed: { label: 'changed channel', condition: 'The user selected another channel.' },
        locked: {
          label: 'locked store',
          condition: 'The channel check reports that the store is locked.',
        },
      },
    },
    preAborted: {
      id: 'unit.updatePlaylist.preAborted',
      title: 'propagates cancellation before the channel check',
      condition: 'The operation starts with an already aborted signal.',
      expectedResult:
        'Rejects with the original reason before checking the channel or dispatching.',
    },
    cancelledAtCheck: {
      id: 'unit.updatePlaylist.cancelledAtCheck',
      title: 'checks for cancellation when confirmation finishes',
      condition: 'The operation is cancelled before it can process the channel check result.',
      expectedResult: 'Rejects with the original cancellation reason and sends no update.',
      patterns: {
        confirmed: {
          label: 'selection confirmed',
          condition: 'The check returned a successful result.',
        },
        refused: { label: 'selection changed', condition: 'The check reported a channel change.' },
      },
    },
    cancelledAfterSend: {
      id: 'unit.updatePlaylist.cancelledAfterSend',
      title: 'checks cancellation before classifying an update',
      condition: 'The transport obtains a response as the operation is cancelled.',
      expectedResult:
        'Rejects with the original cancellation reason after one dispatch without classifying the response.',
      patterns: {
        updated: { label: 'successful response', condition: 'The response carries HTTP 200.' },
        rejected: { label: 'rejection', condition: 'The response carries HTTP 412.' },
        unknown: { label: 'server error', condition: 'The response carries HTTP 503.' },
      },
    },
    inputType: {
      id: 'unit.updatePlaylist.inputType',
      title: 'accepts validated tool edits and requires a change',
      condition:
        'The tool input type and sample empty and invalid edit types are compared with PlaylistEdits.',
      expectedResult:
        'Validated inputs, assigning the original language alone, and clearing a selected description are assignable. An empty edit, a target language alone, or an invalid value is excluded.',
    },
  },
} as const satisfies CaseSuite
