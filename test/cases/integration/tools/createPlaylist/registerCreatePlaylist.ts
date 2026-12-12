import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering and calling the playlist creation tool. */
export const registerCreatePlaylistSuite = {
  testFile: 'test/integration/tools/createPlaylist/registerCreatePlaylist.test.ts',
  cases: {
    definition: {
      id: 'integration.registerCreatePlaylist.definition',
      title: 'publishes playlist creation before Google is connected',
      condition:
        'An MCP client lists the registered tools before Google authorization is available.',
      expectedResult:
        'The list includes create-playlist with readOnlyHint, destructiveHint and idempotentHint set to false, the creation input schema, and an output schema covering created, notExecuted, failed and unconfirmed. Listing tools does not read authorization or send a write.',
    },
    created: {
      id: 'integration.registerCreatePlaylist.created',
      title: 'creates distinct playlists with the same title using default and explicit settings',
      condition:
        'The client submits the same title twice, first on its own and then with a description and visibility.',
      expectedResult:
        'The first write uses private visibility and the next uses the supplied settings. Each call succeeds with status created, its own playlist ID and canonical URL, and a null error in matching structured content and JSON text.',
    },
    invalidInput: {
      id: 'integration.registerCreatePlaylist.invalidInput',
      title: 'rejects invalid creation input before the runner or write starts',
      condition: 'The client supplies arguments outside the published input schema.',
      expectedResult:
        'The SDK returns an input validation error before the runner, authorization provider or write is invoked.',
    },
    notExecuted: {
      id: 'integration.registerCreatePlaylist.notExecuted',
      title: 'stops before sending when authorization is missing or the selected channel changes',
      condition:
        'Google is not connected, or the selected channel changes after authorization and before the write.',
      expectedResult:
        'No write is sent. The client receives isError: true, status notExecuted, null playlistId and playlistUrl, and the public code (3201 or 3210) and message in structured content and JSON text.',
    },
    failed: {
      id: 'integration.registerCreatePlaylist.failed',
      title: 'reports a confirmed rejection of playlist creation',
      condition:
        'YouTube rejects the creation request with HTTP 400 and reason playlistTitleRequired.',
      expectedResult:
        'The client receives isError: true, status failed, null playlistId and playlistUrl, and public error 3303 in matching structured content and JSON text.',
    },
    unconfirmed: {
      id: 'integration.registerCreatePlaylist.unconfirmed',
      title: 'reports an unconfirmed creation without sending another write',
      condition:
        'The write is sent and its response is lost, or the server returns a success status with invalid JSON.',
      expectedResult:
        'Only one write is sent. The client receives isError: true, status unconfirmed, null playlistId and playlistUrl, and public error 3304 in matching structured content and JSON text.',
    },
  },
} as const satisfies CaseSuite
