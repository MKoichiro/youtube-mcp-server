import type { CaseSuite } from '#test/cases/types'

/** Check local classification of channel IDs, handles, and channel URLs. */
export const normalizeChannelReferenceSuite = {
  testFile: 'test/unit/normalizeChannelReference.test.ts',
  cases: {
    id: {
      id: 'unit.normalizeChannelReference.id',
      title: 'returns the channel ID',
      condition: 'A raw channel ID or a channel URL identifies the same channel.',
      expectedResult: 'Returns an ID reference with the original channel ID.',
      patterns: {
        direct: {
          label: 'raw ID',
          condition: 'The input is a channel ID containing digits, an underscore, and a hyphen.',
        },
        home: { label: 'channel home', condition: 'The HTTPS channel home URL includes www.' },
        playlists: {
          label: 'playlists tab',
          condition: 'The scheme is omitted and the tab ends with a slash.',
        },
        videos: {
          label: 'videos tab',
          condition: 'The URL has mixed-case scheme and host and the default HTTPS port.',
        },
        shorts: {
          label: 'Shorts tab',
          condition: 'A trailing query has another ID and the URL has a fragment.',
        },
        streams: { label: 'streams tab', condition: 'Only the identifier is percent-encoded.' },
      },
    },
    handle: {
      id: 'unit.normalizeChannelReference.handle',
      title: 'returns the handle including its at sign',
      condition: 'A direct handle or a supported URL points to a channel by handle.',
      expectedResult: 'Returns a handle reference preserving the handle text.',
      patterns: {
        direct: {
          label: 'raw Unicode handle',
          condition: 'The Japanese handle includes its initial at sign.',
        },
        ascii: {
          label: 'case-sensitive handle',
          condition: 'The handle contains mixed-case ASCII characters.',
        },
        home: { label: 'handle home', condition: 'The channel home uses a raw Unicode handle.' },
        playlists: {
          label: 'playlists tab',
          condition: 'The URL contains percent-encoded Japanese text and a tab.',
        },
        videos: { label: 'videos tab', condition: 'The scheme is omitted and www is present.' },
        shorts: {
          label: 'Shorts tab',
          condition: 'The encoded at sign and handle are decoded together.',
        },
        streams: {
          label: 'streams tab',
          condition: 'Unrelated parameters and a fragment follow the streams tab.',
        },
      },
    },
    invalid: {
      id: 'unit.normalizeChannelReference.invalid',
      title: 'reports an invalid channel reference',
      condition: 'The reference does not match a supported channel identifier or URL.',
      expectedResult: 'Returns INPUT_INVALID_CHANNEL_REFERENCE with public code 2009.',
      patterns: {
        empty: { label: 'empty input', condition: 'The input is empty.' },
        name: {
          label: 'display name',
          condition: 'A display name is supplied without an at sign.',
        },
        shortId: { label: 'short ID', condition: 'The ID is one character too short.' },
        longId: { label: 'long ID', condition: 'The ID is one character too long.' },
        idPrefix: { label: 'wrong ID prefix', condition: 'The ID starts with a lowercase prefix.' },
        idCharacters: { label: 'non-ASCII ID', condition: 'The ID contains a Unicode character.' },
        emptyHandle: { label: 'empty handle', condition: 'Only an at sign is provided.' },
        handleSpace: { label: 'handle with space', condition: 'The handle contains a space.' },
        handleControl: {
          label: 'handle with control character',
          condition: 'The handle contains a control character.',
        },
        invalidUnicode: {
          label: 'unpaired surrogate',
          condition: 'The input ends with an unpaired surrogate.',
        },
        rawEscape: {
          label: 'percent escape in raw handle',
          condition: 'A raw handle contains percent-encoded text.',
        },
        handleSlash: {
          label: 'path in raw handle',
          condition: 'A direct handle is followed by a slash and a tab.',
        },
        handleBackslash: {
          label: 'backslash in handle',
          condition: 'A direct handle contains a backslash.',
        },
        queryInHandle: {
          label: 'query mark in handle',
          condition: 'A direct handle contains a question mark.',
        },
        fragmentInHandle: {
          label: 'fragment mark in handle',
          condition: 'A direct handle contains a number sign.',
        },
        http: { label: 'HTTP URL', condition: 'The URL specifies HTTP.' },
        otherHost: {
          label: 'other host',
          condition: 'The hostname extends beyond the allowed domain.',
        },
        credentials: {
          label: 'URL credentials',
          condition: 'The authority includes user information.',
        },
        port: { label: 'non-default port', condition: 'The URL specifies port 444.' },
        noScheme: {
          label: 'network-path reference',
          condition: 'The hostname is preceded by two slashes.',
        },
        missingSchemeSlash: {
          label: 'incomplete HTTPS scheme',
          condition: 'The scheme is followed by a single slash.',
        },
        urlBackslash: {
          label: 'backslash in URL',
          condition: 'The host and path are separated by a backslash.',
        },
        video: { label: 'individual Short', condition: 'The path points to a Shorts video.' },
        unsupportedTab: {
          label: 'unsupported tab',
          condition: 'The channel URL points to the about tab.',
        },
        extraSegment: {
          label: 'extra segment',
          condition: 'The path has an additional segment after a known tab.',
        },
        emptySegment: {
          label: 'empty path segment',
          condition: 'The path has two slashes before the tab.',
        },
        dotSegment: {
          label: 'parent directory',
          condition: 'The URL would match only after removing a parent-directory segment.',
        },
        idOnHandlePath: {
          label: 'ID on handle path',
          condition: 'The raw channel ID appears without the channel path prefix.',
        },
        handleOnIdPath: {
          label: 'handle on ID path',
          condition: 'The channel path contains a handle instead of an ID.',
        },
        idInQuery: {
          label: 'ID in query only',
          condition: 'The channel ID is supplied in a query without a channel path.',
        },
        escapedTab: {
          label: 'encoded tab',
          condition: 'The tab is percent-encoded instead of a literal supported tab.',
        },
        badEscape: {
          label: 'malformed percent escape',
          condition: 'The encoded identifier ends abruptly.',
        },
        badUtf: {
          label: 'invalid UTF-8',
          condition: 'The encoded identifier contains an invalid UTF-8 sequence.',
        },
        decodedSlash: {
          label: 'encoded slash',
          condition: 'Decoding the handle introduces a path separator.',
        },
        decodedBackslash: {
          label: 'encoded backslash',
          condition: 'Decoding the handle introduces a backslash.',
        },
        decodedControl: {
          label: 'encoded control character',
          condition: 'Decoding the handle introduces a control character.',
        },
        decodedSpace: {
          label: 'encoded space',
          condition: 'Decoding the handle introduces a space.',
        },
        doubleEscape: {
          label: 'double encoding',
          condition: 'One decoding pass leaves a percent escape in the handle.',
        },
      },
    },
  },
} as const satisfies CaseSuite
