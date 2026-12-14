import type { CaseSuite } from '#test/cases/types'

/** Verify the conversion of a search.list response into one page. */
export const parseSearchResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/search/parseSearchResponse.test.ts',
  cases: {
    mixed: {
      id: 'unit.parseSearchResponse.mixed',
      title: 'keeps mixed results in response order with their own identifiers',
      condition:
        'A channel, a playlist and a video have different snippet fields, thumbnail sizes and dimensions. The reported page size differs from the row count.',
      expectedResult:
        'Builds each URL from the resource ID, keeps publisher fields separate, preserves empty text, named images, date offset, region, counts and token, and omits both etag fields.',
    },
    missing: {
      id: 'unit.parseSearchResponse.missing',
      title: 'returns an identifiable video without a snippet',
      condition:
        'Only the video identity is present. The region, counts and next token are omitted.',
      expectedResult:
        'Keeps all fields with null for unknown values, an empty thumbnail map, both count keys and a null next token.',
    },
    broadcasts: {
      id: 'unit.parseSearchResponse.broadcasts',
      title: 'preserves each broadcast state for repeated results',
      condition:
        'The same video appears with upcoming, live, completed and an unfamiliar broadcast value.',
      expectedResult: 'Returns all four rows in order and uses null only for the unfamiliar state.',
    },
    empty: {
      id: 'unit.parseSearchResponse.empty',
      title: 'accepts an empty page and preserves zero counts',
      condition: 'The response has no candidates and one count is missing.',
      expectedResult:
        'Returns an empty array, preserves the token and replaces only the missing count with null.',
      patterns: {
        last: { label: 'last page', condition: 'The token is null and the total is zero.' },
        more: {
          label: 'continued page',
          condition: 'A token is present and the page count is zero.',
        },
      },
    },
    invalidPage: {
      id: 'unit.parseSearchResponse.invalidPage',
      title: 'rejects a malformed search page',
      condition: 'A page field is invalid.',
      expectedResult: 'Returns error 3006 without any page data.',
      patterns: {
        missingItems: { label: 'missing items', condition: 'The items key is absent.' },
        invalidItems: { label: 'invalid items', condition: 'The items value is an object.' },
        region: { label: 'invalid region', condition: 'The region is numeric.' },
        total: { label: 'negative total', condition: 'The estimated total is negative.' },
        perPage: { label: 'fractional count', condition: 'The page count is fractional.' },
        emptyToken: { label: 'empty token', condition: 'The next token is an empty string.' },
        numericToken: { label: 'numeric token', condition: 'The next token is a number.' },
      },
    },
    invalidItem: {
      id: 'unit.parseSearchResponse.invalidItem',
      title: 'rejects the entire page when one result is malformed',
      condition: 'A valid video precedes an invalid item on a continued page.',
      expectedResult: 'Returns error 3006 without exposing the valid result or next token.',
      patterns: {
        missingKind: { label: 'missing kind', condition: 'The video ID lacks its resource kind.' },
        unknownKind: { label: 'unknown kind', condition: 'The resource kind is unsupported.' },
        wrongId: { label: 'wrong ID field', condition: 'A video has only a channel ID.' },
        videoId: { label: 'video ID', condition: 'The video ID is too short.' },
        channelId: { label: 'channel ID', condition: 'The channel ID is too short.' },
        playlistId: { label: 'playlist ID', condition: 'The playlist ID contains a slash.' },
        description: { label: 'description', condition: 'The description is numeric.' },
        publisher: { label: 'publisher ID', condition: 'The publisher channel ID is malformed.' },
        publishedAt: {
          label: 'publication time',
          condition: 'The publication time has no time zone.',
        },
        broadcast: { label: 'broadcast state', condition: 'The broadcast state is numeric.' },
        missingUrl: { label: 'missing URL', condition: 'A thumbnail lacks a URL.' },
        emptyUrl: { label: 'empty URL', condition: 'A thumbnail URL is empty.' },
        width: { label: 'negative width', condition: 'A thumbnail has a negative width.' },
        height: { label: 'fractional height', condition: 'A thumbnail has a fractional height.' },
      },
    },
  },
} satisfies CaseSuite
