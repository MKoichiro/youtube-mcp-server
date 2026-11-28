import type { CaseSuite } from '#test/cases/types'

/** Check normalization of playlist IDs and URLs and classification of unrecognized input. */
export const normalizePlaylistIdSuite = {
  testFile: 'test/unit/normalizePlaylistId.test.ts',
  cases: {
    direct: {
      id: 'unit.normalizePlaylistId.direct',
      title: 'preserves a raw playlist ID',
      condition: 'The input is a nonempty ID containing only allowed characters.',
      expectedResult: 'Returns the original playlist ID.',
      patterns: {
        single: { label: 'single letter', condition: 'The ID has one letter.' },
        punctuation: {
          label: 'mixed characters',
          condition: 'The ID contains digits, a hyphen, and an underscore.',
        },
        digits: { label: 'numeric text', condition: 'The ID consists entirely of digits.' },
      },
    },
    url: {
      id: 'unit.normalizePlaylistId.url',
      title: 'extracts one playlist ID from the playlist page URL',
      condition: 'The HTTPS playlist page URL specifies a single valid list value.',
      expectedResult: 'Returns the same playlist ID as a direct input.',
      patterns: {
        canonical: {
          label: 'canonical page',
          condition: 'The page contains only the list parameter.',
        },
        share: {
          label: 'shared URL',
          condition: 'Sharing parameters and a fragment surround the selected list.',
        },
        escaped: { label: 'encoded ID', condition: 'The ID has percent-encoded punctuation.' },
        standardOrigin: {
          label: 'equivalent origin',
          condition: 'The URL uses uppercase scheme and host with the default port.',
        },
      },
    },
    invalid: {
      id: 'unit.normalizePlaylistId.invalid',
      title: 'reports an invalid playlist argument',
      condition: 'The string supplies neither a valid raw ID nor a supported playlist URL.',
      expectedResult: 'Returns INPUT_INVALID_PLAYLIST with public code 2007.',
      patterns: {
        empty: { label: 'empty text', condition: 'The input is empty.' },
        space: { label: 'space in raw ID', condition: 'The raw ID ends in a space.' },
        encodedId: { label: 'encoded raw ID', condition: 'The raw ID contains a percent escape.' },
        unicode: { label: 'non-ASCII ID', condition: 'The raw ID contains Japanese characters.' },
        missingSlash: {
          label: 'incomplete scheme separator',
          condition: 'The scheme has only one slash.',
        },
        backslash: { label: 'backslash', condition: 'The URL contains a backslash.' },
        whitespace: {
          label: 'line break',
          condition: 'A raw line break interrupts the query value.',
        },
        parseFailure: {
          label: 'malformed URL',
          condition: 'The address cannot be parsed as a URL.',
        },
        http: { label: 'HTTP', condition: 'The URL uses HTTP.' },
        bareHost: { label: 'bare host', condition: 'The hostname lacks www.' },
        otherHost: { label: 'unrelated host', condition: 'The URL belongs to another domain.' },
        port: { label: 'non-default port', condition: 'The URL specifies port 444.' },
        credentials: {
          label: 'credentials in URL',
          condition: 'The URL includes a username and password.',
        },
        watch: { label: 'video page', condition: 'The list parameter is on a watch page.' },
        noList: { label: 'missing list', condition: 'The query has no list parameter.' },
        emptyList: { label: 'empty list', condition: 'The only list value is empty.' },
        repeated: {
          label: 'duplicate list',
          condition: 'Two list parameters contain the same ID.',
        },
        encodedKey: {
          label: 'encoded duplicate key',
          condition: 'Percent decoding produces a second list key.',
        },
        plus: {
          label: 'form-encoded space',
          condition: 'A plus in the query value decodes to a space.',
        },
        slashValue: {
          label: 'encoded separator',
          condition: 'The list value decodes to an ID containing a slash.',
        },
        doubleEscape: {
          label: 'double encoding',
          condition: 'The list value still contains a percent sign after one decoding pass.',
        },
      },
    },
  },
} as const satisfies CaseSuite
