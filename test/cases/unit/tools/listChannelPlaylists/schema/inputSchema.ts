import type { CaseSuite } from '#test/cases/types'

/** Check the input contract for listing the public playlists of a specified channel. */
export const listChannelPlaylistsInputSchemaSuite = {
  testFile: 'test/unit/tools/listChannelPlaylists/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listChannelPlaylistsInputSchema.accepted',
      title: 'preserves first page and continuation arguments',
      condition:
        'The arguments specify a channel with an optional size or a nonempty cursor alone.',
      expectedResult:
        'The public schema accepts the input and parsing preserves the supplied fields and values.',
      patterns: {
        id: { label: 'channel ID', condition: 'The first page supplies only a raw channel ID.' },
        handle: { label: 'handle', condition: 'The channel is identified by its handle.' },
        url: { label: 'channel URL', condition: 'A channel tab URL identifies the first page.' },
        emptyChannel: {
          label: 'empty channel',
          condition: 'An empty channel string is left for reference normalization.',
        },
        displayName: {
          label: 'display name',
          condition: 'A channel display name is left for reference normalization.',
        },
        minimum: { label: 'minimum page size', condition: 'The first page size is one.' },
        maximum: { label: 'maximum page size', condition: 'The first page size is fifty.' },
        cursor: { label: 'continuation', condition: 'The cursor is the only supplied property.' },
        whitespaceCursor: {
          label: 'whitespace cursor',
          condition: 'A nonempty string of spaces is left for cursor decoding.',
        },
      },
    },
    rejected: {
      id: 'unit.listChannelPlaylistsInputSchema.rejected',
      title: 'rejects invalid channel listing arguments',
      condition: 'The arguments violate the documented input contract.',
      expectedResult: 'The public schema and runtime validation both reject the arguments.',
      patterns: {
        empty: { label: 'empty input', condition: 'Both the channel and cursor are absent.' },
        onlySize: { label: 'only page size', condition: 'Only a page size is supplied.' },
        mixed: {
          label: 'channel and cursor',
          condition: 'The continuation also supplies a channel.',
        },
        cursorWithSize: {
          label: 'cursor and size',
          condition: 'The continuation also supplies a page size.',
        },
        all: {
          label: 'all three keys',
          condition: 'The continuation also supplies both first page fields.',
        },
        zero: { label: 'zero size', condition: 'The requested page size is zero.' },
        overLimit: { label: 'large size', condition: 'The requested page size exceeds fifty.' },
        fraction: {
          label: 'fractional size',
          condition: 'The requested page size is not an integer.',
        },
        stringSize: { label: 'string size', condition: 'The page size is a numeric string.' },
        nullSize: { label: 'null size', condition: 'The page size is null.' },
        nullChannel: { label: 'null channel', condition: 'The channel is null.' },
        numberChannel: { label: 'numeric channel', condition: 'The channel is a number.' },
        emptyCursor: { label: 'empty cursor', condition: 'The cursor is an empty string.' },
        nullCursor: { label: 'null cursor', condition: 'The cursor is null.' },
        numberCursor: { label: 'numeric cursor', condition: 'The cursor is a number.' },
        unknown: {
          label: 'unknown first page key',
          condition: 'A first page includes an unexpected property.',
        },
        unknownContinuation: {
          label: 'unknown continuation key',
          condition: 'A continuation includes an unexpected property.',
        },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
      },
    },
    explicitUndefined: {
      id: 'unit.listChannelPlaylistsInputSchema.explicitUndefined',
      title: 'rejects explicitly undefined optional fields',
      condition: 'JavaScript supplies an optional property with the value undefined.',
      expectedResult: 'Runtime validation rejects the arguments.',
      patterns: {
        pageSize: {
          label: 'undefined size',
          condition: 'The first page explicitly sets the page size to undefined.',
        },
        cursor: {
          label: 'undefined cursor',
          condition: 'The first page explicitly sets the cursor to undefined.',
        },
        channel: {
          label: 'undefined channel',
          condition: 'The continuation explicitly sets the channel to undefined.',
        },
        continuationSize: {
          label: 'undefined continuation size',
          condition: 'The continuation explicitly sets the page size to undefined.',
        },
      },
    },
    publicFields: {
      id: 'unit.listChannelPlaylistsInputSchema.publicFields',
      title: 'describes the cursor and first page size for MCP clients',
      condition: 'An MCP client inspects the public input schema.',
      expectedResult:
        'The schema describes the previous nextCursor and the default of fifty, while leaving pageSize unset.',
    },
    parsedType: {
      id: 'unit.listChannelPlaylistsInputSchema.parsedType',
      title: 'preserves the two distinct argument forms in the handler type',
      condition: 'TypeScript checks the parsed type and the handler input type.',
      expectedResult:
        'Both types accept first pages and continuations and exclude mixed or explicitly undefined fields.',
    },
  },
} satisfies CaseSuite
