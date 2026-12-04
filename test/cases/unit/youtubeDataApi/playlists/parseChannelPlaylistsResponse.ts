import type { CaseSuite } from '#test/cases/types'

/** Case definitions for parsing a single page of public channel playlists. */
export const parseChannelPlaylistsResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/parseChannelPlaylistsResponse.test.ts',
  cases: {
    order: {
      id: 'unit.parseChannelPlaylistsResponse.order',
      title: 'keeps public rows in response order with duplicates',
      condition:
        'Private and unlisted rows surround two public playlists, one repeated. One public ID is malformed.',
      expectedResult:
        'Returns only the three public rows and the opaque token unchanged. The malformed ID and missing count become null; an empty title and zero count remain.',
    },
    empty: {
      id: 'unit.parseChannelPlaylistsResponse.empty',
      title: 'returns an empty public page with its continuation state',
      condition: 'There are no visible playlists.',
      expectedResult:
        'Returns an empty list and the original nonempty token or null for the last page.',
      patterns: {
        omitted: {
          label: 'empty final page',
          condition: 'The items array is empty and the token is absent.',
        },
        nullToken: {
          label: 'explicit final page',
          condition: 'The only item is private and the token is null.',
        },
        filtered: {
          label: 'filtered continued page',
          condition: 'All items are private or unlisted and a next token is present.',
        },
        noRows: {
          label: 'empty continued page',
          condition: 'YouTube supplies a next token with an empty items array.',
        },
      },
    },
    invalidPage: {
      id: 'unit.parseChannelPlaylistsResponse.invalidPage',
      title: 'rejects a malformed response with the default error and diagnostic path',
      condition: 'The page or its token has an invalid shape.',
      expectedResult:
        'Returns no page and the standard public message for 3006 with the diagnostic path and description in params.',
      patterns: {
        nullPage: { label: 'null response', condition: 'The whole response is null.' },
        arrayPage: { label: 'array response', condition: 'The whole response is an array.' },
        missingItems: {
          label: 'missing items',
          condition: 'The response has a next token but no items property.',
        },
        invalidItems: { label: 'invalid items', condition: 'The items property is an object.' },
        emptyToken: {
          label: 'empty token',
          condition: 'A public row precedes an empty next token.',
        },
        numericToken: {
          label: 'numeric token',
          condition: 'The only row is private and the next token is a number.',
        },
      },
    },
    unknownPrivacy: {
      id: 'unit.parseChannelPlaylistsResponse.unknownPrivacy',
      title: 'discards the page when any row has unknown visibility',
      condition: 'At least one item has no verifiable privacy status.',
      expectedResult:
        'Returns only a failure with the fixed privacy message and reason under 3006, without a page or cause.',
      patterns: {
        first: {
          label: 'unverified first row',
          condition: 'The first row is null and a public row follows.',
        },
        last: {
          label: 'unverified last row',
          condition:
            'A visible row is followed by an unknown privacy value and a next token is present.',
        },
        missingStatus: {
          label: 'missing status',
          condition: 'A row without status follows a private row.',
        },
        invalidToken: {
          label: 'privacy takes precedence',
          condition: 'Both a row with null visibility and an invalid token occur on one page.',
        },
      },
    },
    mcpMessage: {
      id: 'unit.parseChannelPlaylistsResponse.mcpMessage',
      title: 'returns only the privacy-specific error through the MCP runner',
      condition:
        'The parser sees a public row, a playlist with an unknown visibility and title, and a next token.',
      expectedResult:
        'The runner returns an MCP error containing exactly the fixed text and [3006]. It supplies no structured content, partial results, token, or upstream values.',
    },
  },
} as const satisfies CaseSuite
