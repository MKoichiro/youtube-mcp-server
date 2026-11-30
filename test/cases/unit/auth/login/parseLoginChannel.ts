import type { CaseSuite } from '#test/cases/types'

/** Identify a single channel to register from the list returned during login. */
export const parseLoginChannelSuite = {
  testFile: 'test/unit/auth/login/parseLoginChannel.test.ts',
  cases: {
    metadata: {
      id: 'unit.parseLoginChannel.metadata',
      title: 'accepts one named channel on a complete page',
      condition: 'The channel has a valid ID and title and a malformed liked playlist ID.',
      expectedResult: 'Returns exactly its ID and its original display name.',
      patterns: {
        omitted: { label: 'no page metadata', condition: 'The page omits all pagination details.' },
        pageSize: {
          label: 'page capacity exceeds the item count',
          condition: 'The total is one and the page capacity is two.',
        },
        absentTotal: { label: 'absent total', condition: 'The page has an empty metadata object.' },
        nullTotal: {
          label: 'null total',
          condition: 'The total is null and one page token is empty while the other is null.',
        },
      },
    },
    unknownName: {
      id: 'unit.parseLoginChannel.unknownName',
      title: 'retains the channel ID when its display name is unavailable',
      condition: 'The response has a single valid ID.',
      expectedResult: 'Returns the same ID and a null display name.',
      patterns: {
        omitted: { label: 'missing snippet', condition: 'The item has no snippet.' },
        null: { label: 'null snippet', condition: 'The snippet is null.' },
        malformed: { label: 'malformed snippet', condition: 'The snippet is a number.' },
        noTitle: { label: 'missing title', condition: 'The snippet has no title.' },
        nonText: { label: 'non-text title', condition: 'The title is a number.' },
        blank: { label: 'blank title', condition: 'The title contains only whitespace.' },
      },
    },
    unconfirmed: {
      id: 'unit.parseLoginChannel.unconfirmed',
      title: 'requires one unambiguous channel',
      condition: 'The page shape is valid but does not identify exactly one channel.',
      expectedResult:
        'Returns an AppError named AUTH_CHANNEL_UNCONFIRMED (3205) with empty params and no cause.',
      patterns: {
        none: { label: 'empty page', condition: 'The items array is empty.' },
        multiple: {
          label: 'two different channels',
          condition: 'Two channels have the same title and different IDs.',
        },
        duplicate: {
          label: 'duplicate channel',
          condition: 'Two identical items appear despite a reported total of one.',
        },
        next: { label: 'next page', condition: 'One visible item has a next page token.' },
        previous: {
          label: 'previous page',
          condition: 'One visible item has a previous page token.',
        },
        zeroTotal: { label: 'reported zero', condition: 'The total is zero despite one item.' },
        largerTotal: {
          label: 'reported multiple',
          condition: 'The total is two despite one visible item.',
        },
        noId: { label: 'missing ID', condition: 'The only item has a title but no ID.' },
        blankId: { label: 'empty ID', condition: 'The ID is an empty string.' },
        whitespaceId: { label: 'space in the ID', condition: 'The ID contains an internal space.' },
        numericId: { label: 'numeric ID', condition: 'The ID is a number.' },
      },
    },
    malformed: {
      id: 'unit.parseLoginChannel.malformed',
      title: 'rejects malformed channel list metadata',
      condition: 'The response does not have the expected list structure.',
      expectedResult:
        'Returns an AppError named YOUTUBE_RESPONSE_INVALID (3006) with empty params and no cause.',
      patterns: {
        nullBody: { label: 'null body', condition: 'The response is null.' },
        missingItems: {
          label: 'absent items',
          condition: 'The response does not contain an items property.',
        },
        invalidItems: { label: 'non-array items', condition: 'The items property is an object.' },
        invalidNext: {
          label: 'non-text next token',
          condition: 'The next page token is a number.',
        },
        invalidPrevious: {
          label: 'non-text previous token',
          condition: 'The previous page token is an object.',
        },
        invalidPageInfo: { label: 'null metadata', condition: 'Page metadata is explicitly null.' },
        nonInteger: { label: 'fractional total', condition: 'The total is not a whole number.' },
        negative: { label: 'negative total', condition: 'The total is negative.' },
        stringTotal: { label: 'non-numeric total', condition: 'The total is a string.' },
      },
    },
  },
} as const satisfies CaseSuite
