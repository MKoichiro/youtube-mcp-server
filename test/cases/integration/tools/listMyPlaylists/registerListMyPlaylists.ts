import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the owned playlists tool. */
export const registerListMyPlaylistsSuite = {
  testFile: 'test/integration/tools/listMyPlaylists/registerListMyPlaylists.test.ts',
  cases: {
    definition: {
      id: 'integration.registerListMyPlaylists.definition',
      title: 'publishes the read-only playlist tool before Google is connected',
      condition: 'A connected MCP client lists the registered tools.',
      expectedResult:
        'The tool describes the active channel and pagination, publishes its input and output schemas, and does not start a request or read authorization.',
    },
    pages: {
      id: 'integration.registerListMyPlaylists.pages',
      title: 'reads the first and final pages using the published cursor',
      condition: 'A client requests one playlist and then passes only the returned cursor.',
      expectedResult:
        'Both calls request read access and use the injected runner and its request signal for authorization and retrieval. The client receives ordered rows and matching JSON text, with a null cursor on the last page.',
    },
    invalidInput: {
      id: 'integration.registerListMyPlaylists.invalidInput',
      title: 'rejects invalid input before reading authorization',
      condition: 'The client calls the tool with an invalid input object.',
      expectedResult:
        'The SDK returns an input validation error before starting the runner or reading authorization.',
      patterns: {
        both: { label: 'conflicting inputs', condition: 'The call includes pageSize and cursor.' },
        size: { label: 'invalid page size', condition: 'The page size exceeds 50.' },
        cursor: { label: 'wrong cursor type', condition: 'The cursor is numeric.' },
        extra: { label: 'unknown property', condition: 'The call includes a channel ID.' },
      },
    },
    reconnect: {
      id: 'integration.registerListMyPlaylists.reconnect',
      title: 'retries an unconnected request after Google login on the same connection',
      condition: 'The client calls with no arguments before and after authorization is available.',
      expectedResult:
        'The first request returns login guidance with code 3201 and skips retrieval. The second reads authorization again and returns an empty final page with the default page size.',
    },
    invalidOutput: {
      id: 'integration.registerListMyPlaylists.invalidOutput',
      title: 'rejects an invalid successful playlist page',
      condition: 'The retrieval returns a row with a negative item count.',
      expectedResult: 'The SDK reports an output validation error using the registered schema.',
    },
    cancellation: {
      id: 'integration.registerListMyPlaylists.cancellation',
      title: 'forwards client cancellation to playlist retrieval',
      condition: 'The client cancels its request after page retrieval starts.',
      expectedResult:
        'The client request rejects and the runner, authorization provider and retrieval observe the same aborted request signal.',
    },
  },
} as const satisfies CaseSuite
