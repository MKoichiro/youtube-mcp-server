import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering and calling the tool that adds videos to a playlist. */
export const registerAddVideosToPlaylistSuite = {
  testFile: 'test/integration/tools/addVideosToPlaylist/registerAddVideosToPlaylist.test.ts',
  cases: {
    definition: {
      id: 'integration.registerAddVideosToPlaylist.definition',
      title: 'publishes the playlist addition tool before Google is connected',
      condition:
        'An MCP client lists the registered tools before Google authorization is available.',
      expectedResult:
        'The list includes add-videos-to-playlist with readOnlyHint, destructiveHint and idempotentHint set to false. The input schema requires a destination and one to ten video references. The output schema describes ordered item results and stopReason. Listing tools does not require authorization.',
    },
    invalidInput: {
      id: 'integration.registerAddVideosToPlaylist.invalidInput',
      title: 'rejects invalid addition arguments before starting the runner',
      condition:
        'The client supplies arguments outside the input schema, including zero or eleven videos.',
      expectedResult:
        'The SDK rejects each invalid request before the runner, authorization or any write starts.',
    },
    invalidDestination: {
      id: 'integration.registerAddVideosToPlaylist.invalidDestination',
      title: 'returns the public error text for an invalid destination',
      condition:
        'The input passes SDK validation but the destination cannot be normalized as a playlist ID.',
      expectedResult:
        'The MCP response has isError: true and the public message with code 2007 as text only. No structured result, authorization or write follows.',
    },
    authorization: {
      id: 'integration.registerAddVideosToPlaylist.authorization',
      title: 'reports unsent videos before Google login and adds a video after login',
      condition:
        'The client calls before connecting Google, then retries on the same connection after obtaining write access.',
      expectedResult:
        'The first call sends no write and returns isError: true with every input marked notExecuted and public stopReason code 3201. The authorized call can add one video to the destination.',
    },
    ordered: {
      id: 'integration.registerAddVideosToPlaylist.ordered',
      title: 'adds ten references in input order including repeated videos',
      condition:
        'The client submits ten entries to a confirmed destination, including ID and URL references to the same video.',
      expectedResult:
        'Sends one insert for each occurrence in order, including duplicates. The successful response preserves the original inputs and corresponding playlistItemId values in order, with a null stopReason and matching structured content and JSON text.',
    },
    videoFailures: {
      id: 'integration.registerAddVideosToPlaylist.videoFailures',
      title:
        'continues after individual video rejections and succeeds when all are rejected individually',
      condition:
        'YouTube returns videoNotFound for an item before a successful insert. In another call every video is rejected individually.',
      expectedResult:
        'An individual rejection produces a failed item with error 3301. Both calls return isError: false and a null stopReason, including the call with no added items.',
    },
    operationStop: {
      id: 'integration.registerAddVideosToPlaylist.operationStop',
      title: 'keeps completed and unsent items when the second insert is unconfirmed',
      condition:
        'The client supplies three videos. The first insert succeeds and the second receives HTTP 503.',
      expectedResult:
        'Returns isError: true with the first item added, the second unconfirmed, the third notExecuted and stopReason code 3304. Only two inserts are sent.',
    },
    finalStop: {
      id: 'integration.registerAddVideosToPlaylist.finalStop',
      title: 'reports an operation failure when the playlist rejects the final video',
      condition:
        'The first of two inserts succeeds. The second receives HTTP 403 because the playlist has reached its maximum item count.',
      expectedResult:
        'Returns isError: true with the first item added, the final item failed and stopReason code 3302. Exactly two inserts are sent.',
    },
    likedDestination: {
      id: 'integration.registerAddVideosToPlaylist.likedDestination',
      title: 'adds to the selected channel’s Liked videos playlist only when its ID matches',
      condition:
        'The destination is absent from the owned playlists. The client tries both the ID of the selected channel’s Liked videos playlist and a different ID.',
      expectedResult:
        'The matching ID permits one insert. The other ID returns isError: true with stopReason code 3302 and no insert.',
    },
  },
} as const satisfies CaseSuite
