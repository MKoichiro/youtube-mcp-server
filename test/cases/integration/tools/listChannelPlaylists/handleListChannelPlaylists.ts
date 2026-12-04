import type { CaseSuite } from '#test/cases/types'

/** Verify the public channel playlist handler through the SDK and its loopback HTTP endpoint. */
export const handleListChannelPlaylistsSuite = {
  testFile: 'test/integration/tools/listChannelPlaylists/handleListChannelPlaylists.test.ts',
  cases: {
    handlePages: {
      id: 'integration.handleListChannelPlaylists.handlePages',
      title: 'reads one public playlist page at a time with the API key',
      condition:
        'A channel tab URL identifies a handle. The first page has only private and unlisted rows plus a token. The last has public and private rows.',
      expectedResult:
        'The first call looks up the handle once and returns an empty page with a cursor. The continuation sends one listing with the resolved ID, original size and exact upstream token. It returns the public rows in order with a null cursor. Every GET uses the server API key, without opening the authorization store.',
      patterns: {
        unlinked: {
          label: 'no Google connection',
          condition: 'The store has no authorization record.',
        },
        linked: {
          label: 'another channel is linked',
          condition: 'The store holds a ready record with a different active channel.',
        },
      },
    },
    directId: {
      id: 'integration.handleListChannelPlaylists.directId',
      title: 'lists a raw channel ID directly with the default page size',
      condition:
        'The client specifies only the channel ID and YouTube returns no playlists or token.',
      expectedResult:
        'Exactly one playlist request uses the given ID, size 50 and no page token. The handler returns an empty final page for that ID.',
    },
    failure: {
      id: 'integration.handleListChannelPlaylists.failure',
      title: 'stops on a handle lookup or listing failure',
      condition: 'A single HTTP response prevents the handler from returning a public page.',
      expectedResult: 'Returns the classified error without page data after one request.',
      patterns: {
        missingHandle: {
          label: 'unavailable handle',
          condition: 'The handle lookup returns zero matches.',
          expectedResult: 'Returns error 3235 after the channel lookup, without listing playlists.',
        },
        unknownPrivacy: {
          label: 'unknown privacy',
          condition:
            'A public row precedes a row without visibility and YouTube supplies a next token.',
          expectedResult: 'Returns error 3006 after one listing, without a partial page or cursor.',
        },
        expiredToken: {
          label: 'expired page token',
          condition: 'YouTube rejects the saved token from a valid continuation cursor.',
          expectedResult: 'Returns error 2008 after one listing, without retrying the request.',
        },
      },
    },
  },
} as const satisfies CaseSuite
