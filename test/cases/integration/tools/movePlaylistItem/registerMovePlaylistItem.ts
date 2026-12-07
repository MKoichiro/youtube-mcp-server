import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the playlist item move tool. */
export const registerMovePlaylistItemSuite = {
  testFile: 'test/integration/tools/movePlaylistItem/registerMovePlaylistItem.test.ts',
  cases: {
    definition: {
      id: 'integration.registerMovePlaylistItem.definition',
      title: 'publishes the destructive move tool before Google is connected',
      condition: 'An MCP client lists the tools after registering the playlist item move tool.',
      expectedResult:
        'The definition includes the input and output schemas, readOnlyHint set to false and destructiveHint set to true. Listing the tool does not request authorization.',
    },
    invalidInput: {
      id: 'integration.registerMovePlaylistItem.invalidInput',
      title: 'rejects invalid move arguments before requesting authorization',
      condition: 'The client calls the move tool with arguments that violate its input schema.',
      expectedResult:
        'The SDK returns an input validation error before the runner or authorization provider is called.',
    },
    authorization: {
      id: 'integration.registerMovePlaylistItem.authorization',
      title: 'requests write access and reports an unconnected move as not executed',
      condition: 'A client requests a move with valid arguments before Google is connected.',
      expectedResult:
        'The provider receives a write request. The client gets notExecuted and code 3201 in matching structured content and JSON text, without a confirmed position.',
    },
    moved: {
      id: 'integration.registerMovePlaylistItem.moved',
      title: 'returns the confirmed one-based position for the selected playlist entry',
      condition: 'An authorized client requests a move and YouTube confirms the updated entry.',
      expectedResult:
        'The client receives a successful moved result with the playlist and entry IDs, the confirmed position and a null error. Structured content and JSON text agree.',
    },
    outOfRange: {
      id: 'integration.registerMovePlaylistItem.outOfRange',
      title: 'reports an out-of-range position before sending an update',
      condition: 'The requested destination exceeds the number of entries in the owned playlist.',
      expectedResult:
        'The client receives notExecuted and code 3311 in matching structured content and JSON text. No position is returned and no update is sent.',
    },
    rejected: {
      id: 'integration.registerMovePlaylistItem.rejected',
      title: 'reports a rejected move as failed without a confirmed position',
      condition: 'YouTube explicitly rejects the update for the selected entry.',
      expectedResult:
        'The client receives failed and code 3310 in matching structured content and JSON text. The failure omits the position.',
    },
    unconfirmed: {
      id: 'integration.registerMovePlaylistItem.unconfirmed',
      title: 'reports an unconfirmed move and tells the client how to check its position',
      condition: 'The update is submitted but its result cannot be confirmed.',
      expectedResult:
        'The client receives unconfirmed and code 3304 in matching structured content and JSON text, without a confirmed position. The message directs the caller to check the same entry using list-playlist-items.',
    },
  },
} as const satisfies CaseSuite
