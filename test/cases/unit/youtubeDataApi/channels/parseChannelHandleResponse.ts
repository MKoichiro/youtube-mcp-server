import type { CaseSuite } from '#test/cases/types'

/** Case definitions for public channel handle lookup responses. */
export const parseChannelHandleResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/channels/parseChannelHandleResponse.test.ts',
  cases: {
    matched: {
      id: 'unit.parseChannelHandleResponse.matched',
      title: 'returns the matching channel ID',
      condition: 'The response contains one channel and no other page.',
      expectedResult: 'Returns the exact ID carried by the channel item.',
      patterns: {
        idOnly: {
          label: 'only the channel ID',
          condition: 'The response omits optional metadata.',
        },
        totalOne: {
          label: 'one reported result',
          condition: 'The reported total equals the number of items.',
        },
        metadataOmitted: {
          label: 'omitted count',
          condition: 'The page metadata omits the total and the channel has unrelated fields.',
        },
        emptyNext: {
          label: 'empty next token',
          condition: 'The next token is empty, the previous token and total are null.',
        },
      },
    },
    empty: {
      id: 'unit.parseChannelHandleResponse.empty',
      title: 'returns null for a complete lookup with no match',
      condition: 'The response contains no channel items or other page.',
      expectedResult: 'Returns a successful null result.',
      patterns: {
        itemsOnly: {
          label: 'empty items',
          condition: 'The response contains an empty array without page metadata.',
        },
        zeroTotal: {
          label: 'zero reported results',
          condition: 'The reported total matches the empty array.',
        },
        omittedItemsWithZero: {
          label: 'omitted items with zero reported results',
          condition: 'The response contains only pageInfo with totalResults equal to zero.',
        },
        emptyPrevious: {
          label: 'empty previous token',
          condition: 'The previous token is empty and the next token is null.',
        },
        nullTotal: {
          label: 'null count',
          condition: 'The total is null and no page tokens are present.',
        },
      },
    },
    malformed: {
      id: 'unit.parseChannelHandleResponse.malformed',
      title: 'reports malformed channel lookup data',
      condition: 'The response violates the schema for a complete handle lookup.',
      expectedResult:
        'Returns YOUTUBE_RESPONSE_INVALID (3006) with a validation detail for the invalid field.',
      patterns: {
        nullBody: { label: 'null body', condition: 'The response body is null.' },
        missingItems: { label: 'missing items and count', condition: 'The response is empty.' },
        nullItems: { label: 'null items', condition: 'The items property is null.' },
        nullItemsWithZero: {
          label: 'null items with zero reported results',
          condition: 'The items property is explicitly null and the reported total is zero.',
        },
        omittedItemsWithMatch: {
          label: 'omitted items with a reported match',
          condition: 'The response omits items but reports one result.',
        },
        omittedItemsWithNext: {
          label: 'omitted items with a next page',
          condition: 'The response omits items and reports zero results but includes a next token.',
        },
        objectItems: {
          label: 'object in place of an array',
          condition: 'The items property is a channel object.',
        },
        duplicate: {
          label: 'two identical channels',
          condition: 'The response repeats the same valid channel.',
        },
        several: {
          label: 'two different channels',
          condition: 'The response includes two distinct valid channels.',
        },
        noItem: { label: 'null channel', condition: 'The only item is null.' },
        missingId: { label: 'missing ID', condition: 'The only channel object omits the ID.' },
        numericId: { label: 'numeric ID', condition: 'The only channel ID is a number.' },
        shortId: {
          label: 'truncated ID',
          condition: 'One character is missing from the channel ID.',
        },
        wrongPrefix: {
          label: 'lowercase prefix',
          condition: 'The channel ID prefix is in lowercase.',
        },
        next: {
          label: 'next page after an empty page',
          condition: 'The empty page includes a next page token.',
        },
        previous: {
          label: 'previous page for a single match',
          condition: 'The single match includes a previous page token.',
        },
        numericToken: { label: 'numeric token', condition: 'The next page token is a number.' },
        invalidPageInfo: { label: 'invalid metadata', condition: 'The pageInfo object is null.' },
        negativeTotal: { label: 'negative count', condition: 'The total is negative.' },
        fractionalTotal: {
          label: 'fractional count',
          condition: 'The total is a fractional number.',
        },
        stringTotal: {
          label: 'string count',
          condition: 'The total is text instead of an integer.',
        },
      },
    },
    inconsistent: {
      id: 'unit.parseChannelHandleResponse.inconsistent',
      title: 'rejects a count inconsistent with the returned channels',
      condition:
        'All fields have valid types, but the reported total differs from the number of items.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) without schema validation details.',
      patterns: {
        hiddenMatch: {
          label: 'reported match on an empty page',
          condition: 'No channel is returned but the total is one.',
        },
        zero: {
          label: 'zero total with a match',
          condition: 'A channel is returned but the total is zero.',
        },
        multiple: {
          label: 'total greater than one',
          condition: 'A channel is returned but the total is two.',
        },
      },
    },
  },
} as const satisfies CaseSuite
