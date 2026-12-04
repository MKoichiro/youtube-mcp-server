import type { CaseSuite } from '#test/cases/types'

/** Check partial playlist updates from the handler through the YouTube SDK and MCP response. */
export const handleUpdatePlaylistSuite = {
  testFile: 'test/integration/tools/updatePlaylist/handleUpdatePlaylist.test.ts',
  cases: {
    updated: {
      id: 'integration.handleUpdatePlaylist.updated',
      title: 'returns the normalized playlist ID after one conditional update',
      condition:
        'The selected channel owns the playlist. The lookup requests translations and returns the original settings and resource tag for the playlist.',
      expectedResult:
        'After both reads the selection is confirmed. A single PUT uses the resource tag and original authorization, and the MCP result reports updated with no error.',
      patterns: {
        rename: {
          label: 'rename by URL',
          condition:
            'Only the title changes. Both reads and the write use the normalized ID where needed, preserving the original description and language.',
        },
        changeOriginalLanguage: {
          label: 'select a registered translation as the new original',
          condition:
            'Only the new original language is supplied. The Japanese display row differs from the original text.',
          expectedResult:
            'The PUT makes the English translation the original and preserves the old Japanese title and description in the translation dictionary.',
        },
        visibility: {
          label: 'change visibility by ID',
          condition:
            'An empty description and new visibility are requested. The lookup and write include status, preserving the language and podcast setting.',
        },
      },
    },
    notOwned: {
      id: 'integration.handleUpdatePlaylist.notOwned',
      title: 'stops after the ownership list excludes the playlist',
      condition: 'The selected channel owns another playlist but not the requested ID.',
      expectedResult:
        'Only the ownership GET is sent. The MCP error reports notExecuted and code 3305.',
    },
    missingAtLookup: {
      id: 'integration.handleUpdatePlaylist.missingAtLookup',
      title: 'reports a playlist missing from the settings lookup before writing',
      condition: 'Ownership is confirmed but the ID lookup returns no items.',
      expectedResult:
        'The two GET requests are followed by no PUT. The result reports notExecuted and code 3305 with a message identifying the settings lookup.',
    },
    firstTranslationWithoutTitle: {
      id: 'integration.handleUpdatePlaylist.firstTranslationWithoutTitle',
      title: 'identifies the missing title after looking up the new translation',
      condition:
        'Only an English description is supplied for a Japanese playlist without an English translation.',
      expectedResult:
        'Two GET requests establish the missing translation. The result reports notExecuted and code 3309 with the title guidance before any final channel check or PUT.',
    },
    invalidTranslation: {
      id: 'integration.handleUpdatePlaylist.invalidTranslation',
      title: 'stops before writing when a translation cannot be preserved',
      condition: 'The settings lookup returns a translation with a null description.',
      expectedResult:
        'Returns notExecuted and code 3006 after the two reads. No final channel check or PUT is made.',
    },
    changedChannel: {
      id: 'integration.handleUpdatePlaylist.changedChannel',
      title: 'stops after the channel changes between the lookup and the update',
      condition:
        'The original values are present but the final selection check detects another channel.',
      expectedResult:
        'Returns notExecuted with code 3210 after the two GET requests. No update is sent.',
    },
    afterDispatch: {
      id: 'integration.handleUpdatePlaylist.afterDispatch',
      title: 'reports the outcome of one conditional write without reading again',
      condition: 'Ownership and lookup succeed. The update does not return a matching success.',
      expectedResult:
        'Both GET requests are followed by exactly one conditional PUT. The result has matching structured content and JSON text with an error flag.',
      patterns: {
        missing: {
          label: 'missing at dispatch',
          condition: 'The PUT returns 404 playlistNotFound.',
          expectedResult:
            'Reports failed and code 3305 with a message identifying the update request.',
        },
        conflict: {
          label: 'stale resource tag',
          condition: 'The PUT returns 412.',
          expectedResult: 'Reports failed and code 3308 with no subsequent lookup or write.',
        },
        ambiguous: {
          label: 'different resource',
          condition: 'The update response has another playlist ID.',
          expectedResult: 'Reports unconfirmed and code 3304 with no subsequent lookup or write.',
        },
      },
    },
  },
} as const satisfies CaseSuite
