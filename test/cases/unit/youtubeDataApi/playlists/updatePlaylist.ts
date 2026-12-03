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
        'Sends an update once on the original client with the resource tag and other supplied options. Keeps the original headers and passes the same submitted values to the classifier.',
    },
    mergeValues: {
      id: 'unit.updatePlaylist.mergeValues',
      title: 'combines requested edits with the original resource',
      condition: 'The user changes one or more fields on an owned playlist.',
      expectedResult:
        'Submits the intended parts and values to response validation, preserving the distinction between omitted and empty fields.',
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
        'Validated inputs and a description clear are assignable. Empty or invalid edits are excluded.',
    },
  },
} as const satisfies CaseSuite
