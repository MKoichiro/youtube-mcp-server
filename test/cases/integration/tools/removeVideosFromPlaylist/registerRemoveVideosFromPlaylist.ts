import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering removal of selected playlist entries. */
export const registerRemoveVideosFromPlaylistSuite = {
  testFile:
    'test/integration/tools/removeVideosFromPlaylist/registerRemoveVideosFromPlaylist.test.ts',
  cases: {
    definition: {
      id: 'integration.registerRemoveVideosFromPlaylist.definition',
      title: 'advertises the destructive entry removal tool without requesting authorization',
      condition: 'A client lists tools after only the removal tool has been registered.',
      expectedResult:
        'The client sees the required playlist and entry IDs, status-dependent output fields and destructive annotation. Discovery does not run the tool or request authorization.',
    },
    completed: {
      id: 'integration.registerRemoveVideosFromPlaylist.completed',
      title: 'removes distinct entries from the requested list in selection order',
      condition: 'A client sends a playlist URL, a repeated entry ID and an absent ID.',
      expectedResult:
        'The runner passes the same request signal to write authorization, ownership, membership and deletion. The client receives one ordered row per distinct ID, with matching structured content and JSON text.',
    },
    itemFailure: {
      id: 'integration.registerRemoveVideosFromPlaylist.itemFailure',
      title: 'returns the failed item and the next successful removal as a completed call',
      condition:
        'The first selected entry is already gone at deletion time and the second can be removed.',
      expectedResult:
        'The client receives a completed call with no stop reason, code 3306 on the failed row, and a removed row for the second entry.',
    },
    stopped: {
      id: 'integration.registerRemoveVideosFromPlaylist.stopped',
      title: 'reports confirmed, unconfirmed and unsent entries when a write outcome is unknown',
      condition: 'One removal succeeds, the next has an uncertain outcome, and one entry remains.',
      expectedResult:
        'The MCP error contains matching structured content and JSON text with stop reason 3304, ordered individual statuses, and no additional deletion attempt.',
    },
    authorization: {
      id: 'integration.registerRemoveVideosFromPlaylist.authorization',
      title: 'obtains write access at each call and reports a blocked request with a body',
      condition: 'The same MCP client calls before and after the channel has write access.',
      expectedResult:
        'The first call reports code 3233 and an unexecuted row without reading or deleting entries. The second call obtains authorization again and succeeds.',
    },
    cancellation: {
      id: 'integration.registerRemoveVideosFromPlaylist.cancellation',
      title: 'cancels an ongoing membership check before any deletion',
      condition: 'The client cancels the request while membership lookup is pending.',
      expectedResult:
        'The client call rejects and the shared request signal aborts. Releasing the pending lookup does not dispatch a deletion.',
    },
    invalidPlaylist: {
      id: 'integration.registerRemoveVideosFromPlaylist.invalidPlaylist',
      title: 'returns a text-only error for an invalid playlist reference',
      condition: 'The call passes input schema validation but the playlist string is invalid.',
      expectedResult:
        'The tool runner returns error 2007 without structured content or any authorization or deletion call.',
    },
    invalidInput: {
      id: 'integration.registerRemoveVideosFromPlaylist.invalidInput',
      title: 'rejects invalid removal arguments before starting the runner',
      condition: 'A client calls the tool with input outside the published schema.',
      expectedResult:
        'The SDK rejects the call with an input validation error before authorization or deletion.',
      patterns: {
        missing: { label: 'missing IDs', condition: 'The request has no entry ID array.' },
        empty: { label: 'empty array', condition: 'The entry ID array is empty.' },
        comma: {
          label: 'joined IDs',
          condition: 'Two IDs are passed in one comma-separated string.',
        },
        extra: {
          label: 'extra field',
          condition: 'The request includes a video ID alongside the entry IDs.',
        },
      },
    },
  },
} as const satisfies CaseSuite
