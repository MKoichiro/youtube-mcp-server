import type { CaseSuite } from '#test/cases/types'

/** Exercise read authorization, Liked videos lookup, item retrieval, and the final channel check. */
export const handleListMyLikedVideosSuite = {
  testFile: 'test/unit/tools/listMyLikedVideos/handleListMyLikedVideos.test.ts',
  cases: {
    empty: {
      id: 'unit.handleListMyLikedVideos.empty',
      title: 'confirms an empty final page after looking up the active channel playlist',
      condition: 'The request omits the page size and the Liked videos playlist is empty.',
      expectedResult:
        'Uses read access, the same client and signal, and size 50. Returns the verified ID, empty items and a null cursor after the final channel check.',
    },
    continuedRows: {
      id: 'unit.handleListMyLikedVideos.continuedRows',
      title: 'returns only video IDs and titles on the final continuation page',
      condition: 'The API returns entry IDs and positions for a Liked videos cursor.',
      expectedResult:
        'Fetches with the saved settings and confirms the channel. Each returned row contains only videoId and title, including nulls, and the final cursor is null.',
    },
    invalidCursor: {
      id: 'unit.handleListMyLikedVideos.invalidCursor',
      title: 'rejects an invalid continuation before either YouTube request',
      condition: 'A read client is available for the selected channel.',
      expectedResult:
        'Returns code 2008 before the playlist lookup, item retrieval or final check.',
      patterns: {
        malformed: { label: 'malformed cursor', condition: 'The cursor is not decodable.' },
        channel: {
          label: 'different channel',
          condition: 'The cursor belongs to a different channel.',
        },
        tool: {
          label: 'different tool',
          condition: 'The cursor belongs to the regular playlist items tool.',
        },
      },
    },
    authorizationFailure: {
      id: 'unit.handleListMyLikedVideos.authorizationFailure',
      title: 'returns the read authorization failure before resolving the cursor',
      condition: 'The store is locked and the supplied cursor is invalid.',
      expectedResult:
        'Returns the original authorization failure and skips both requests and the final check.',
    },
    lookupFailure: {
      id: 'unit.handleListMyLikedVideos.lookupFailure',
      title: 'returns the original channel lookup failure on a continuation',
      condition: 'The continuation cursor is valid but the lookup cannot verify the playlist.',
      expectedResult: 'Returns the same failure without fetching items or confirming the channel.',
      patterns: {
        unavailable: {
          label: 'no Liked videos ID',
          condition: 'The channel supplied no Liked videos playlist ID.',
        },
        channel: {
          label: 'token channel mismatch',
          condition: 'The token identifies another YouTube channel.',
        },
      },
    },
    pageFailure: {
      id: 'unit.handleListMyLikedVideos.pageFailure',
      title: 'preserves a retrieval failure on a continuation',
      condition: 'The verified playlist matches the cursor, but fetching the next page fails.',
      expectedResult:
        'Requests the verified ID with the saved size and token over OAuth. Returns the original failure without confirming.',
    },
    confirmationFailure: {
      id: 'unit.handleListMyLikedVideos.confirmationFailure',
      title: 'withholds fetched items when the active channel changes',
      condition: 'Item retrieval succeeds but the final channel check reports a selection change.',
      expectedResult: 'Returns the original channel change failure after fetching the page.',
    },
    cancelBeforeStart: {
      id: 'unit.handleListMyLikedVideos.cancelBeforeStart',
      title: 'stops before obtaining read access on an already cancelled request',
      condition: 'The request is aborted before the handler is called.',
      expectedResult: 'Rejects with the abort reason without calling any dependency.',
    },
    cancelDuring: {
      id: 'unit.handleListMyLikedVideos.cancelDuring',
      title: 'prioritizes cancellation at each asynchronous boundary',
      condition: 'A dependency aborts the signal while returning a failure.',
      expectedResult: 'Rejects with the exact abort reason and skips all subsequent operations.',
      patterns: {
        authorize: {
          label: 'read authorization',
          condition: 'Cancellation occurs while obtaining the client.',
        },
        lookup: {
          label: 'playlist lookup',
          condition: 'Cancellation occurs while looking up the Liked videos playlist.',
        },
        fetch: {
          label: 'item retrieval',
          condition: 'Cancellation occurs while retrieving items.',
        },
        confirm: {
          label: 'channel confirmation',
          condition: 'Cancellation occurs during the final selection check.',
        },
      },
    },
    unexpected: {
      id: 'unit.handleListMyLikedVideos.unexpected',
      title: 'propagates an unexpected lookup rejection',
      condition: 'The channel lookup rejects its promise with a TypeError.',
      expectedResult: 'Rejects with the same exception and skips item retrieval and confirmation.',
    },
  },
} as const satisfies CaseSuite
