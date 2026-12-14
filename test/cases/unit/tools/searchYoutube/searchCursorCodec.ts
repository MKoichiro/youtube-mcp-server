import type { CaseSuite } from '#test/cases/types'

/** Verify the search cursor representation, condition checks, and isolation from playlist tools. */
export const searchCursorCodecSuite = {
  testFile: 'test/unit/tools/searchYoutube/searchCursorCodec.test.ts',
  cases: {
    valid: {
      id: 'unit.searchCursorCodec.valid',
      title: 'preserves resolved search conditions and pagination',
      condition: 'The encoder receives a valid search payload.',
      expectedResult:
        'The base64url cursor contains exactly the supplied JSON fields without padding. Decoding restores the conditions, page size, and token unchanged.',
      patterns: {
        minimum: {
          label: 'minimum page size',
          condition: 'The request specifies only the video type and requests one result.',
        },
        mixed: {
          label: 'mixed targets',
          condition:
            'All three types, a Unicode query with operators, a sort order, the maximum page size, and an opaque token are supplied.',
        },
        video: {
          label: 'resolved channel and video filters',
          condition:
            'Video conditions include a resolved channel ID, captions, coordinates, radius, a timestamp with an offset, and a region.',
        },
        channel: {
          label: 'show channels',
          condition: 'The request targets channels with the show filter.',
        },
      },
    },
    otherTool: {
      id: 'unit.searchCursorCodec.otherTool',
      title: 'rejects cursors exchanged between search and public playlist listings',
      condition:
        'Each decoder receives a valid cursor issued by the other tool for the same page size and token.',
      expectedResult: 'Search returns error 2015 and the playlist decoder returns null.',
    },
    invalidPayload: {
      id: 'unit.searchCursorCodec.invalidPayload',
      title: 'rejects invalid search cursor fields',
      condition:
        'The same payload is supplied to the encoder and as base64url JSON to the decoder.',
      expectedResult: 'Encoding throws ZodError and decoding returns error 2015.',
      patterns: {
        nullRoot: { label: 'null root', condition: 'The payload is null.' },
        version: { label: 'unknown version', condition: 'The cursor version is unsupported.' },
        tool: { label: 'other tool', condition: 'The tool name identifies a playlist listing.' },
        missingConditions: {
          label: 'missing conditions',
          condition: 'The resolved search conditions are absent.',
        },
        missingSize: {
          label: 'missing page size',
          condition: 'The requested page size is absent.',
        },
        zero: { label: 'zero page size', condition: 'The requested page size is zero.' },
        overLimit: { label: 'large page size', condition: 'The page size exceeds the maximum.' },
        fraction: { label: 'fractional page size', condition: 'The page size is not an integer.' },
        stringSize: { label: 'string page size', condition: 'The page size is a numeric string.' },
        missingToken: { label: 'missing token', condition: 'The page token is absent.' },
        emptyToken: { label: 'empty token', condition: 'The page token is an empty string.' },
        numericToken: { label: 'numeric token', condition: 'The page token is a number.' },
        unknown: { label: 'extra key', condition: 'The root contains an API key field.' },
      },
    },
    invalidConditions: {
      id: 'unit.searchCursorCodec.invalidConditions',
      title: 'rejects invalid resolved conditions',
      condition: 'The search payload contains invalid conditions but valid pagination fields.',
      expectedResult: 'Encoding throws ZodError and decoding returns the cursor error 2015.',
      patterns: {
        missingType: { label: 'missing type', condition: 'The query has no resolved type array.' },
        emptyType: { label: 'empty types', condition: 'The type array is empty.' },
        scalarType: { label: 'scalar type', condition: 'The type is a single string.' },
        unknownType: { label: 'unknown type', condition: 'The target type is unsupported.' },
        duplicate: { label: 'duplicate type', condition: 'The same type occurs twice.' },
        blank: { label: 'blank query', condition: 'The search query contains only whitespace.' },
        nullQuery: { label: 'null query', condition: 'The search query is explicitly null.' },
        shortId: { label: 'short channel ID', condition: 'The channel ID suffix is too short.' },
        handle: {
          label: 'channel handle',
          condition: 'The channel ID contains an unresolved handle.',
        },
        wrongOrder: { label: 'unknown order', condition: 'The sort order is unsupported.' },
        numericRadius: { label: 'numeric radius', condition: 'The location radius is a number.' },
        mixed: {
          label: 'captions on mixed targets',
          condition: 'The caption filter targets both videos and playlists.',
        },
        channelOnly: {
          label: 'channel filter on videos',
          condition: 'A channel type filter targets videos.',
        },
        videoOnly: {
          label: 'video filter on channels',
          condition: 'The explicit video duration filter targets channels even with the any value.',
        },
        conflicting: {
          label: 'incompatible filters',
          condition: 'A channel type and a live event filter occur together.',
        },
        unknown: {
          label: 'private search option',
          condition: 'The conditions include a parameter reserved for authenticated searches.',
        },
        unresolved: {
          label: 'unresolved channel reference',
          condition: 'The conditions contain the public channel argument instead of a resolved ID.',
        },
      },
    },
    stableOrder: {
      id: 'unit.searchCursorCodec.stableOrder',
      title: 'emits the canonical version 1 field order',
      condition: 'The caller supplies a valid search payload with the page token first.',
      expectedResult:
        'The encoder produces the canonical UTF-8 JSON cursor without padding and the decoder restores the original fields.',
    },
    wire: {
      id: 'unit.searchCursorCodec.wire',
      title: 'rejects malformed or non-canonical cursor strings',
      condition: 'The decoder receives an invalid representation.',
      expectedResult: 'Decoding returns error 2015.',
      patterns: {
        empty: { label: 'empty', condition: 'The cursor is an empty string.' },
        alphabet: { label: 'alphabet', condition: 'The cursor contains a slash.' },
        padding: { label: 'padding', condition: 'The cursor ends with base64 padding.' },
        tailBits: {
          label: 'unused bits',
          condition: 'An unused bit is set in the last character.',
        },
        newline: { label: 'newline', condition: 'The cursor ends with a newline.' },
        invalidJson: { label: 'incomplete JSON', condition: 'The closing brace is missing.' },
        jsonSpace: { label: 'extra space', condition: 'The JSON has leading whitespace.' },
        duplicate: { label: 'duplicate field', condition: 'The JSON declares the version twice.' },
        reordered: {
          label: 'reordered fields',
          condition: 'The encoded JSON begins with the token.',
        },
        invalidUtf8: {
          label: 'invalid UTF-8',
          condition: 'The page token contains an invalid byte.',
        },
      },
    },
  },
} as const satisfies CaseSuite
