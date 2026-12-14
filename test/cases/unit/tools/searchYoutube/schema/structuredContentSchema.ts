import type { CaseSuite } from '#test/cases/types'

/** Ensure the published search page and its runtime validation agree. */
export const searchYoutubeOutputSchemaSuite = {
  testFile: 'test/unit/tools/searchYoutube/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.searchYoutubeOutputSchema.accepted',
      title: 'preserves a complete public search page',
      condition: 'All public fields are present.',
      expectedResult: 'The published schema and Zod accept the page and preserve its values.',
      patterns: {
        final: { label: 'empty final page', condition: 'The page has no known counts or cursor.' },
        continuation: {
          label: 'empty intermediate page',
          condition: 'A cursor is available despite zero items.',
        },
        mixed: {
          label: 'mixed results',
          condition: 'All three resources appear with nullable fields and named images.',
        },
      },
    },
    required: {
      id: 'unit.searchYoutubeOutputSchema.required',
      title: 'requires keys even when their values may be null',
      condition: 'One field is omitted from the page, page information, item or image.',
      expectedResult: 'The published schema and Zod reject each omission.',
    },
    invalidPage: {
      id: 'unit.searchYoutubeOutputSchema.invalidPage',
      title: 'rejects invalid public page information',
      condition: 'The items array is empty.',
      expectedResult: 'Both the published schema and Zod reject the page.',
      patterns: {
        token: {
          label: 'raw token',
          condition: 'A YouTube token is exposed alongside the cursor.',
        },
        etag: { label: 'page tag', condition: 'The page includes an API entity tag.' },
        cursor: { label: 'empty cursor', condition: 'The cursor is an empty string.' },
        region: { label: 'numeric region', condition: 'The viewing region is a number.' },
        info: { label: 'null page information', condition: 'The counts object is null.' },
        negative: { label: 'negative total', condition: 'The approximate total is negative.' },
        fraction: { label: 'fractional count', condition: 'The page count is fractional.' },
      },
    },
    invalidItem: {
      id: 'unit.searchYoutubeOutputSchema.invalidItem',
      title: 'rejects a malformed public result',
      condition: 'The page contains a single item.',
      expectedResult: 'Both the published schema and Zod reject the page.',
      patterns: {
        type: { label: 'unknown type', condition: 'The resource type is unsupported.' },
        videoId: { label: 'video identifier', condition: 'The video ID is too short.' },
        channelId: { label: 'channel identifier', condition: 'A channel carries a video ID.' },
        playlistId: {
          label: 'playlist identifier',
          condition: 'The playlist ID contains a slash.',
        },
        publisher: { label: 'publishing channel', condition: 'The publisher ID is too short.' },
        etag: { label: 'item tag', condition: 'The result includes an API entity tag.' },
        state: {
          label: 'unknown broadcast state',
          condition: 'An unsupported broadcast string reaches the public item.',
        },
        images: {
          label: 'image array',
          condition: 'The thumbnails are an array instead of a size map.',
        },
        url: { label: 'empty image URL', condition: 'One image has an empty URL.' },
        width: { label: 'negative width', condition: 'One image has a negative width.' },
      },
    },
    url: {
      id: 'unit.searchYoutubeOutputSchema.url',
      title: 'requires the canonical URL for the resource',
      condition: 'The URL of each resource points to a different ID.',
      expectedResult: 'Zod reports the mismatch at the URL of the affected item.',
    },
    pageTypes: {
      id: 'unit.searchYoutubeOutputSchema.pageTypes',
      title: 'matches the verified API fields to the public result',
      condition: 'TypeScript compares both page types without their continuation fields.',
      expectedResult: 'The result array, region and page information have identical types.',
    },
  },
} as const satisfies CaseSuite
