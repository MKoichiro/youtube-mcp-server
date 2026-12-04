import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the public channel playlists tool. */
export const registerListChannelPlaylistsSuite = {
  testFile: 'test/integration/tools/listChannelPlaylists/registerListChannelPlaylists.test.ts',
  cases: {
    definition: {
      id: 'integration.registerListChannelPlaylists.definition',
      title: 'publishes the read-only public channel listing and its conditional schemas',
      condition: 'An MCP client lists the tools after registering only the public listing.',
      expectedResult:
        'The client sees one read-only tool with the channel and cursor input alternatives, a playlist page output schema and guidance for use without Google login. Registration and discovery do not start requests.',
    },
    pages: {
      id: 'integration.registerListChannelPlaylists.pages',
      title: 'continues an empty public page using the returned cursor',
      condition:
        'A client supplies a handle and a page size, then sends the cursor from an empty page.',
      expectedResult:
        'The runner handles each request. The injected API-key client resolves the handle once and fetches both pages with their request signals. Structured content and JSON text agree, and the final cursor is null.',
    },
    invalidInput: {
      id: 'integration.registerListChannelPlaylists.invalidInput',
      title: 'rejects invalid page arguments before starting the runner',
      condition: 'A client calls the registered tool with invalid arguments.',
      expectedResult: 'The SDK reports an input validation error before any lookup or retrieval.',
      patterns: {
        missing: { label: 'missing channel', condition: 'No arguments are supplied.' },
        sizeOnly: { label: 'page size alone', condition: 'Only pageSize is supplied.' },
        mixed: { label: 'channel and cursor', condition: 'The call includes both page forms.' },
        cursorSize: {
          label: 'cursor and page size',
          condition: 'The cursor is accompanied by pageSize.',
        },
        emptyCursor: { label: 'empty cursor', condition: 'The cursor is an empty string.' },
        size: { label: 'invalid page size', condition: 'The page size exceeds 50.' },
        extra: {
          label: 'unknown property',
          condition: 'The first page includes an extra property.',
        },
      },
    },
    unavailable: {
      id: 'integration.registerListChannelPlaylists.unavailable',
      title: 'returns the unavailable channel error without a page',
      condition: 'The handle lookup fails because the channel cannot be found.',
      expectedResult:
        'The client receives a single error text with code 3235 and no structured content. No playlist retrieval starts.',
    },
    invalidOutput: {
      id: 'integration.registerListChannelPlaylists.invalidOutput',
      title: 'rejects an invalid public playlist row',
      condition: 'The page fetch supplies a playlist with a negative item count.',
      expectedResult: 'The SDK reports an output validation error using the advertised schema.',
    },
    cancellation: {
      id: 'integration.registerListChannelPlaylists.cancellation',
      title: 'forwards client cancellation to the public page request',
      condition: 'The client aborts a request after playlist retrieval starts.',
      expectedResult:
        'The call rejects and the runner and page retrieval share the aborted request signal.',
    },
  },
} as const satisfies CaseSuite
