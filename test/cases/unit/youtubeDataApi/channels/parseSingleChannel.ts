import type { CaseSuite } from '#test/cases/types'

/** Validate a single channel and retain the fields used by the caller. */
export const parseSingleChannelSuite = {
  testFile: 'test/unit/youtubeDataApi/channels/parseSingleChannel.test.ts',
  cases: {
    success: {
      id: 'unit.parseSingleChannel.success',
      title: 'returns the channel item',
      condition: 'The page identifies one channel with a valid ID.',
      expectedResult:
        'Returns the channel ID and preserves the fields requested for the operation.',
      patterns: {
        idOnly: {
          label: 'only the channel ID',
          condition: 'Both the channel details and page metadata are omitted.',
        },
        details: {
          label: 'login and playlist details',
          condition: 'The item has a title and related playlists. The reported total is one.',
        },
        unknownFields: {
          label: 'unvalidated fields',
          condition: 'A field contains an unexpected value and the page omits its total.',
        },
        nullMetadata: {
          label: 'null and empty pagination values',
          condition: 'The total is null, the next token is empty and the previous token is null.',
        },
      },
    },
    unconfirmed: {
      id: 'unit.parseSingleChannel.unconfirmed',
      title: 'requires exactly one identifiable channel',
      condition: 'The page is structurally valid.',
      expectedResult: 'Returns AUTH_CHANNEL_UNCONFIRMED (3205) with empty params and no cause.',
      patterns: {
        empty: { label: 'no items', condition: 'The items array is empty.' },
        duplicate: {
          label: 'repeated channel',
          condition: 'Two identical items appear despite a reported total of one.',
        },
        next: { label: 'next page', condition: 'One item is present with a next page token.' },
        previous: {
          label: 'previous page',
          condition: 'One item is present with a previous page token.',
        },
        zeroTotal: {
          label: 'reported zero',
          condition: 'The total is zero despite one visible item.',
        },
        largerTotal: {
          label: 'reported multiple',
          condition: 'The total is two despite one visible item.',
        },
        noItem: { label: 'null item', condition: 'The only item is null.' },
        noId: { label: 'absent ID', condition: 'The only item has no ID.' },
        emptyId: { label: 'empty ID', condition: 'The ID is an empty string.' },
        whitespaceId: { label: 'space in ID', condition: 'The ID contains a space.' },
        numericId: { label: 'numeric ID', condition: 'The ID is a number.' },
      },
    },
    malformed: {
      id: 'unit.parseSingleChannel.malformed',
      title: 'rejects an invalid channel list structure',
      condition: 'The response cannot be read as a channel list page.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with empty params and no cause.',
      patterns: {
        missingItems: { label: 'missing items', condition: 'The response omits the items array.' },
        invalidItems: { label: 'non-array items', condition: 'The items property is an object.' },
        invalidNext: { label: 'non-text next token', condition: 'The next token is a number.' },
        invalidPrevious: {
          label: 'non-text previous token',
          condition: 'The previous token is an object.',
        },
        invalidPageInfo: {
          label: 'invalid page metadata',
          condition: 'The pageInfo field is null.',
        },
        fractionalTotal: { label: 'fractional count', condition: 'The total is not an integer.' },
        negativeTotal: { label: 'negative count', condition: 'The total is negative.' },
        stringTotal: { label: 'non-numeric count', condition: 'The total is a string.' },
      },
    },
  },
} as const satisfies CaseSuite
