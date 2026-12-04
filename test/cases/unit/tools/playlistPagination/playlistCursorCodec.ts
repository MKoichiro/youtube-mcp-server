import type { CaseSuite } from '#test/cases/types'

/** Check how playlist cursors preserve request conditions and validate their format on restoration. */
export const playlistCursorCodecSuite = {
  testFile: 'test/unit/tools/playlistPagination/playlistCursorCodec.test.ts',
  cases: {
    examples: {
      id: 'unit.playlistCursorCodec.examples',
      title: 'matches the fixed version 1 cursor representation',
      condition:
        'The caller reads a fixed cursor emitted by the v1.1.0 encoder and encodes the restored fields.',
      expectedResult:
        'Restores the same fields and produces the exact original version 1 cursor from both the payload and its decoded value.',
      patterns: {
        playlists: {
          label: 'v1.0.0 owned playlists',
          condition: 'The cursor identifies the authorized channel.',
        },
        items: {
          label: 'v1.0.0 playlist items',
          condition: 'The cursor identifies both the authorized channel and the playlist.',
        },
        apiKeyItems: {
          label: 'API key playlist items',
          condition: 'The playlist cursor contains an explicit null channel ID.',
        },
        liked: {
          label: 'liked videos',
          condition: 'The cursor identifies the authorized channel and its Liked videos playlist.',
        },
      },
    },
    publicChannel: {
      id: 'unit.playlistCursorCodec.publicChannel',
      title: 'restores the target channel and enforces canonical field order',
      condition:
        'A public channel payload, with channelId set to null, is supplied in a different key order.',
      expectedResult:
        'Encoding produces the fixed JSON order and decoding restores the fields. A wire cursor containing the reordered JSON is rejected.',
    },
    validValues: {
      id: 'unit.playlistCursorCodec.validValues',
      title: 'preserves page settings',
      condition: 'The payload contains supported but non-default retrieval conditions.',
      expectedResult:
        'Decoding restores the page settings and the channel and playlist identities carried by the cursor.',
      patterns: {
        minimum: {
          label: 'minimum page size',
          condition: 'Requests one item from a channel with a short ID.',
        },
        maximum: {
          label: 'maximum page size',
          condition: 'Requests fifty items from a playlist with punctuation in its ID.',
        },
        token: {
          label: 'opaque upstream token',
          condition: 'The token contains whitespace, Unicode, and ordinary base64 punctuation.',
        },
        longToken: {
          label: 'long upstream token',
          condition: 'The token contains more than a thousand characters.',
        },
        publicTarget: {
          label: 'target channel ID with punctuation',
          condition:
            'The public target ID has a 22-character suffix made of underscores and hyphens.',
        },
      },
    },
    missing: {
      id: 'unit.playlistCursorCodec.missing',
      title: 'rejects a missing required field',
      condition: 'One field is absent from an otherwise valid items payload.',
      expectedResult: 'Encoding throws ZodError and decoding returns null.',
      patterns: {
        version: { label: 'version', condition: 'The version field is absent.' },
        channelId: { label: 'channelId', condition: 'The channelId field is absent.' },
        pageSize: { label: 'pageSize', condition: 'The pageSize field is absent.' },
        pageToken: { label: 'pageToken', condition: 'The pageToken field is absent.' },
        tool: { label: 'tool', condition: 'The tool field is absent.' },
        playlistId: { label: 'playlistId', condition: 'The playlistId field is absent.' },
      },
    },
    invalidPayload: {
      id: 'unit.playlistCursorCodec.invalidPayload',
      title: 'rejects an invalid cursor payload',
      condition: 'The encoded JSON does not match the cursor schema.',
      expectedResult: 'Encoding throws ZodError and decoding returns null.',
      patterns: {
        nullRoot: { label: 'null root', condition: 'The payload is null.' },
        array: { label: 'array root', condition: 'The payload is an array.' },
        version: { label: 'unsupported version', condition: 'The version is 2.' },
        stringVersion: { label: 'string version', condition: 'The version is a string.' },
        tool: { label: 'unknown tool', condition: 'The tool name is not a playlist listing tool.' },
        emptyChannel: { label: 'empty channel ID', condition: 'The channel ID is empty.' },
        spaceChannel: {
          label: 'whitespace in channel ID',
          condition: 'The channel ID contains a space.',
        },
        channelType: { label: 'numeric channel ID', condition: 'The channel ID is a number.' },
        nullOwnedChannel: {
          label: 'null channel for owned playlists',
          condition: 'The owned playlist listing requires an authorized channel ID.',
        },
        undefinedItemsChannel: {
          label: 'undefined channel for playlist items',
          condition: 'The items payload contains undefined, which omits the field in JSON.',
        },
        missingLikedChannel: {
          label: 'missing liked videos channel ID',
          condition: 'The liked videos payload omits the channel ID.',
        },
        missingLikedPlaylist: {
          label: 'missing liked videos playlist ID',
          condition: 'The liked videos payload omits the playlist ID.',
        },
        nullLikedChannel: {
          label: 'null liked videos channel ID',
          condition: 'The liked videos payload contains a null channel ID.',
        },
        nullLikedPlaylist: {
          label: 'null liked videos playlist ID',
          condition: 'The liked videos payload contains a null playlist ID.',
        },
        spaceLikedChannel: {
          label: 'whitespace in liked videos channel ID',
          condition: 'The liked videos channel ID contains a space.',
        },
        invalidLikedPlaylist: {
          label: 'invalid liked videos playlist ID',
          condition: 'The liked videos playlist ID contains a slash.',
        },
        extraLikedField: {
          label: 'unknown liked videos field',
          condition: 'The liked videos payload includes an extra field.',
        },
        missingPublicTarget: {
          label: 'missing public target',
          condition: 'The public channel listing omits its target channel ID.',
        },
        missingPublicAuth: {
          label: 'missing authorization identity',
          condition: 'The public channel listing omits the required null channelId.',
        },
        publicWithOAuth: {
          label: 'OAuth channel for a public listing',
          condition: 'The public channel listing supplies a channelId string.',
        },
        nullPublicTarget: {
          label: 'null public target',
          condition: 'The target channel ID is null.',
        },
        shortPublicTarget: {
          label: 'short public target',
          condition: 'The target has the UC prefix but its suffix is too short.',
        },
        handlePublicTarget: {
          label: 'unresolved handle',
          condition:
            'A public channel cursor contains a handle in place of the resolved channel ID.',
        },
        malformedPublicTarget: {
          label: 'malformed target of valid length',
          condition: 'The 22-character suffix includes a slash.',
        },
        playlistOnPublic: {
          label: 'playlist ID on a public listing',
          condition: 'The public playlist listing contains an extra playlist ID.',
        },
        targetOnOwned: {
          label: 'target on an owned listing',
          condition: 'An owned playlist listing includes the public target field.',
        },
        targetOnItems: {
          label: 'target on an item listing',
          condition: 'An API-key item listing includes the public target field.',
        },
        targetOnLiked: {
          label: 'target on a Liked videos listing',
          condition: 'A Liked videos listing includes the public target field.',
        },
        zero: { label: 'zero page size', condition: 'The page size is zero.' },
        large: { label: 'excessive page size', condition: 'The page size is 51.' },
        fraction: { label: 'fractional page size', condition: 'The page size is fractional.' },
        stringSize: { label: 'string page size', condition: 'The page size is a string.' },
        emptyToken: { label: 'empty token', condition: 'The upstream token is empty.' },
        numericToken: { label: 'numeric token', condition: 'The upstream token is a number.' },
        extra: { label: 'unknown field', condition: 'The items payload includes an extra field.' },
        unexpectedPlaylist: {
          label: 'unexpected playlist ID',
          condition: 'A playlist listing payload includes a playlist ID.',
        },
        emptyPlaylist: { label: 'empty playlist ID', condition: 'The playlist ID is empty.' },
        playlistUrl: {
          label: 'playlist URL',
          condition: 'A valid playlist page URL is used in place of a normalized playlist ID.',
        },
        playlistType: { label: 'numeric playlist ID', condition: 'The playlist ID is a number.' },
      },
    },
    invalidText: {
      id: 'unit.playlistCursorCodec.invalidText',
      title: 'rejects an invalid wire representation',
      condition: 'The input string is not a canonical version 1 cursor.',
      expectedResult: 'Decoding returns null.',
      patterns: {
        empty: { label: 'empty cursor', condition: 'The cursor is empty.' },
        alphabet: {
          label: 'ordinary base64 punctuation',
          condition: 'The cursor includes a slash.',
        },
        padding: { label: 'padded encoding', condition: 'The cursor has trailing equals signs.' },
        tailBits: {
          label: 'unused trailing bits',
          condition: 'Unused bits in the last base64url character are nonzero.',
        },
        newline: {
          label: 'cursor whitespace',
          condition: 'A line break follows the base64url text.',
        },
        truncated: { label: 'truncated JSON', condition: 'The JSON object is incomplete.' },
        reordered: {
          label: 'reordered fields',
          condition: 'The tool field appears before version.',
        },
        spaced: { label: 'JSON whitespace', condition: 'A space precedes the JSON object.' },
        duplicate: {
          label: 'duplicate field',
          condition: 'Two version fields decode to a single property.',
        },
        invalidUtf8: {
          label: 'invalid UTF-8',
          condition: 'An invalid UTF-8 byte occurs inside an otherwise valid page token.',
        },
      },
    },
    independent: {
      id: 'unit.playlistCursorCodec.independent',
      title: 'decodes a previously issued cursor repeatedly',
      condition: 'The same fixed cursor is decoded twice before the encoder is called in the test.',
      expectedResult:
        'Both reads restore the same fields, even after the previous result is modified.',
    },
    stableOrder: {
      id: 'unit.playlistCursorCodec.stableOrder',
      title: 'normalizes input field order when encoding',
      condition: 'The caller supplies all required fields in a different order.',
      expectedResult: 'Encoding yields precisely the canonical token for this tool.',
    },
  },
} as const satisfies CaseSuite
