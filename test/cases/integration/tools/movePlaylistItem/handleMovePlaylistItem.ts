import type { CaseSuite } from '#test/cases/types'

/** Check a single playlist move from the tool handler through the OAuth SDK and tool runner. */
export const handleMovePlaylistItemSuite = {
  testFile: 'test/integration/tools/movePlaylistItem/handleMovePlaylistItem.test.ts',
  cases: {
    moved: {
      id: 'integration.handleMovePlaylistItem.moved',
      title: 'updates only the requested occurrence and returns its confirmed position',
      condition:
        'The first and third entries refer to the same video. The caller selects the third by its item ID.',
      expectedResult:
        'The original channel reads ownership and the item, then checks the selection and sends one PUT with that item ID, video reference and zero-based position. The public result reports moved.',
      patterns: {
        first: { label: 'first position', condition: 'Move the third entry to position one.' },
        last: { label: 'last position', condition: 'Move the third entry to position five.' },
        same: { label: 'same position', condition: 'Keep the third entry at position three.' },
      },
    },
    outOfRange: {
      id: 'integration.handleMovePlaylistItem.outOfRange',
      title: 'stops at the ownership response when the destination exceeds its item count',
      condition: 'The owned playlist contains five entries and the caller asks for position six.',
      expectedResult:
        'Returns notExecuted and code 3311 with the confirmed range. Only the ownership GET is sent.',
    },
    changedChannel: {
      id: 'integration.handleMovePlaylistItem.changedChannel',
      title: 'stops after the item lookup when the selected channel has changed',
      condition:
        'The original OAuth client can find the owned playlist and item. The selection check then fails.',
      expectedResult: 'Returns notExecuted and code 3210 after both GET requests, without a PUT.',
    },
    manualSortRequired: {
      id: 'integration.handleMovePlaylistItem.manualSortRequired',
      title: 'reports a manual ordering rejection even for the current position',
      condition:
        'The caller requests the same position and YouTube refuses the PUT with manualSortRequired.',
      expectedResult:
        'Reports failed and code 3310 with manual ordering guidance. The history contains two GET requests and one PUT.',
    },
    disconnected: {
      id: 'integration.handleMovePlaylistItem.disconnected',
      title: 'reports an unknown position when the dispatched update loses its response',
      condition:
        'The original channel and item are valid but the transport disconnects during the PUT.',
      expectedResult:
        'Returns unconfirmed and code 3304 with instructions to check the same entry. Two GET requests and one PUT are sent.',
    },
  },
} as const satisfies CaseSuite
