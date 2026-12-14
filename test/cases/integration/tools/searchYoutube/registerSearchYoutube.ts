import type { CaseSuite } from '#test/cases/types'

/** Check public search discovery, execution and cancellation over in-memory MCP. */
export const registerSearchYoutubeSuite = {
  testFile: 'test/integration/tools/searchYoutube/registerSearchYoutube.test.ts',
  cases: {
    definition: {
      id: 'integration.registerSearchYoutube.definition',
      title: 'advertises the read-only search tool and its page schema',
      condition: 'An MCP client lists tools after only search-youtube is registered.',
      expectedResult:
        'The single read-only tool exposes 26 arguments, requires the cursor to stand alone, and advertises a result page with counts and a next cursor. Discovery needs no lookup or search.',
    },
    pages: {
      id: 'integration.registerSearchYoutube.pages',
      title: 'uses the shared runner and API-key client to continue a filtered search',
      condition:
        'The client requests captioned videos from a handle, then passes only the cursor from an empty page.',
      expectedResult:
        'The runner passes its signal to the handle lookup and searches. The continuation keeps the resolved channel ID, filters and size. Both pages agree in structured content and JSON text. The final cursor is null.',
    },
    invalidInput: {
      id: 'integration.registerSearchYoutube.invalidInput',
      title: 'rejects invalid argument shapes before running the search tool',
      condition: 'An MCP client supplies arguments outside the advertised input schema.',
      expectedResult:
        'The SDK returns a text-only input validation error without a public error number. No runner, channel lookup or search starts.',
      patterns: {
        scalar: { label: 'scalar target', condition: 'The types argument is a string.' },
        extra: { label: 'unknown field', condition: 'The request includes forMine.' },
        size: { label: 'invalid size', condition: 'The requested page size exceeds 50.' },
        mixed: {
          label: 'mixed arguments',
          condition: 'A channel reference accompanies a continuation cursor.',
        },
      },
    },
    invalidSearch: {
      id: 'integration.registerSearchYoutube.invalidSearch',
      title: 'returns the search error number after accepting the argument types',
      condition: 'The SDK accepts the argument shape and invokes the shared runner once.',
      expectedResult:
        'The client receives a text-only tool error with code 2014 before any channel lookup or search.',
      patterns: {
        empty: { label: 'empty input', condition: 'No search criterion is supplied.' },
        sizeOnly: { label: 'page size alone', condition: 'Only a page size is supplied.' },
        conflict: {
          label: 'conflicting targets',
          condition: 'The client combines a channel target with a video caption filter and handle.',
        },
        broken: {
          label: 'malformed cursor',
          condition: 'The cursor string is malformed.',
          expectedResult: 'Returns text-only error 2015 without echoing the cursor or searching.',
        },
        emptyCursor: {
          label: 'empty cursor',
          condition: 'The cursor is an empty string.',
          expectedResult: 'Returns text-only error 2015 without a channel lookup or search.',
        },
      },
    },
    invalidOutput: {
      id: 'integration.registerSearchYoutube.invalidOutput',
      title: 'applies the registered output schema to the search result',
      condition: 'The mocked search returns a negative total count.',
      expectedResult: 'The SDK returns a text-only output validation error.',
    },
    cancellation: {
      id: 'integration.registerSearchYoutube.cancellation',
      title: 'stops before searching when the MCP client cancels a handle lookup',
      condition: 'The client cancels while a handle lookup is pending. The lookup then succeeds.',
      expectedResult:
        'The call rejects and the runner and lookup share the aborted signal. The runner finishes without starting the search.',
    },
  },
} as const satisfies CaseSuite
