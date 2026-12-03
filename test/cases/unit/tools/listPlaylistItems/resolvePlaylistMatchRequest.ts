import type { CaseSuite } from '#test/cases/types'

/** Verify local playlist selection and per-input normalization for filtered listings. */
export const resolvePlaylistMatchRequestSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/resolvePlaylistMatchRequest.test.ts',
  cases: {
    valid: {
      id: 'unit.resolvePlaylistMatchRequest.valid',
      title: 'resolves the playlist and preserves the first occurrence of each normalized video',
      condition:
        'A short URL precedes the same ID. Another raw ID precedes its Shorts URL and is repeated. A watch URL identifies a third video.',
      expectedResult:
        'Returns the normalized playlist ID and three distinct video IDs in first-seen order with an empty inputErrors array.',
      patterns: {
        raw: { label: 'raw playlist ID', condition: 'The playlist reference is a raw ID.' },
        url: {
          label: 'playlist page URL',
          condition: 'The URL contains an encoded ID and an extra sharing parameter.',
        },
      },
    },
    invalidPlaylist: {
      id: 'unit.resolvePlaylistMatchRequest.invalidPlaylist',
      title: 'rejects an invalid playlist before normalizing any video references',
      condition: 'The match array includes both an invalid string and a valid video.',
      expectedResult:
        'Returns the playlist failure with code 2007 and no data. The video normalizer receives no calls.',
      patterns: {
        raw: { label: 'malformed raw ID', condition: 'The playlist ID contains a space.' },
        url: {
          label: 'ambiguous URL',
          condition: 'The playlist URL contains two list parameters.',
        },
      },
    },
    mixed: {
      id: 'unit.resolvePlaylistMatchRequest.mixed',
      title: 'keeps unique valid videos and one public error per invalid input',
      condition:
        'Two videos are mixed with a malformed URL ID and an invalid string repeated with its surrounding spaces.',
      expectedResult:
        'The two valid IDs keep their first-seen order. All three invalid inputs retain their original strings in input order, including the duplicate. Each error contains only the normalization code and message.',
    },
    allInvalid: {
      id: 'unit.resolvePlaylistMatchRequest.allInvalid',
      title: 'succeeds with no video IDs when every match input is invalid',
      condition: 'The inputs have an unsupported protocol, host and URL format respectively.',
      expectedResult:
        'Returns the normalized playlist ID, an empty videoIds array, and one original input with its public code and message for each failure in order.',
    },
  },
} as const satisfies CaseSuite
