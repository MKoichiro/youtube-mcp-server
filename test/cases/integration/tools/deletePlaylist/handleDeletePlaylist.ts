import type { CaseSuite } from '#test/cases/types'

/** Check whole-playlist deletion from the handler through the OAuth SDK and MCP response. */
export const handleDeletePlaylistSuite = {
  testFile: 'test/integration/tools/deletePlaylist/handleDeletePlaylist.test.ts',
  cases: {
    deleted: {
      id: 'integration.handleDeletePlaylist.deleted',
      title: 'deletes only the selected ID after finding it on the next ownership page',
      condition:
        'Two playlists have the same title and contain different entries. The requested playlist appears on page two.',
      expectedResult:
        'The original channel is checked after the second GET. Only the selected playlist receives a DELETE, the other remains, and the success body and text report deleted.',
      patterns: {
        id: { label: 'raw ID', condition: 'The tool receives the target ID.' },
        url: {
          label: 'playlist URL',
          condition: 'The tool receives the target playlist page URL.',
        },
      },
    },
    invalid: {
      id: 'integration.handleDeletePlaylist.invalid',
      title: 'returns an error without a result body for an invalid reference',
      condition: 'The playlist reference cannot be normalized.',
      expectedResult:
        'The MCP response contains text with code 2007 and no structured content. No authorization or request occurs.',
    },
    notOwned: {
      id: 'integration.handleDeletePlaylist.notOwned',
      title: 'stops when all ownership pages exclude the target',
      condition: 'The selected channel owns only other playlists across both pages.',
      expectedResult:
        'Only two GET requests occur. The error body and text report notExecuted and code 3305 with the ownership reason.',
    },
    lookupFailure: {
      id: 'integration.handleDeletePlaylist.lookupFailure',
      title: 'preserves an ownership lookup error before deletion',
      condition: 'The ownership GET returns quotaExceeded and HTTP 403.',
      expectedResult:
        'The MCP error reports notExecuted with quota error 3007. No selection check or deletion follows.',
    },
    changedChannel: {
      id: 'integration.handleDeletePlaylist.changedChannel',
      title: 'stops when the selection changes after finding the target',
      condition:
        'The target is present in the owned list but the selection check reports another channel.',
      expectedResult: 'Returns notExecuted and code 3210 after one GET and no DELETE.',
    },
    missingAtDeletion: {
      id: 'integration.handleDeletePlaylist.missingAtDeletion',
      title: 'reports the playlist missing at the time of deletion',
      condition:
        'Ownership and selection checks succeed. The DELETE returns HTTP 404 with playlistNotFound.',
      expectedResult:
        'One GET and one DELETE occur. The MCP error reports failed and code 3305 with the deletion reason.',
    },
    disconnected: {
      id: 'integration.handleDeletePlaylist.disconnected',
      title: 'reports a lost deletion response without retrying',
      condition: 'The ownership check succeeds and the transport disconnects during the DELETE.',
      expectedResult:
        'After one GET and one DELETE the MCP error reports unconfirmed and code 3304 with guidance to check the playlists.',
    },
  },
} as const satisfies CaseSuite
