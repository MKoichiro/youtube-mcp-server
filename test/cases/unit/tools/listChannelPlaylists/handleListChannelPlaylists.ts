import type { CaseSuite } from '#test/cases/types'

/** Check request resolution, page construction and cancellation for public channel playlists. */
export const handleListChannelPlaylistsSuite = {
  testFile: 'test/unit/tools/listChannelPlaylists/handleListChannelPlaylists.test.ts',
  cases: {
    channelId: {
      id: 'unit.handleListChannelPlaylists.channelId',
      title: 'reads a first page by channel ID',
      condition: 'The first input contains the channel ID directly or in a channel URL.',
      expectedResult:
        'Skips the handle lookup and fetches once with the resolved ID, page size, API-key client and signal. Returns the empty final page.',
      patterns: {
        defaultSize: { label: 'default size', condition: 'A raw ID omits the page size.' },
        maxSize: { label: 'maximum size', condition: 'A channel tab URL requests fifty entries.' },
      },
    },
    handle: {
      id: 'unit.handleListChannelPlaylists.handle',
      title: 'resolves the handle before requesting a first page',
      condition: 'An encoded handle URL requests one entry, and the lookup supplies a channel ID.',
      expectedResult:
        'Looks up the decoded handle once and fetches once by that ID using the same client and signal. Returns the ID and the public row.',
    },
    continuation: {
      id: 'unit.handleListChannelPlaylists.continuation',
      title: 'continues after an empty public page',
      condition:
        'The first request uses a handle and receives a next token with no public rows. Its returned cursor is supplied alone.',
      expectedResult:
        'Returns the target ID, size and complete token in the API-key cursor. The continuation fetches once more without a second lookup and returns a null final cursor.',
    },
    invalidInput: {
      id: 'unit.handleListChannelPlaylists.invalidInput',
      title: 'rejects invalid references and cursors before either request',
      condition: 'The channel reference or the supplied continuation cannot be resolved.',
      expectedResult:
        'Returns code 2009 for the reference or 2008 for the cursor, without a lookup or playlist request.',
      patterns: {
        displayName: { label: 'display name', condition: 'A channel display name is supplied.' },
        malformed: {
          label: 'malformed cursor',
          condition: 'The cursor contains invalid encoding.',
        },
        otherTool: {
          label: 'different tool',
          condition: 'The cursor belongs to the owned playlist tool.',
        },
      },
    },
    lookupFailure: {
      id: 'unit.handleListChannelPlaylists.lookupFailure',
      title: 'returns the original lookup failure',
      condition: 'The handle lookup fails.',
      expectedResult: 'Returns the same failure object without requesting playlists.',
    },
    pageFailure: {
      id: 'unit.handleListChannelPlaylists.pageFailure',
      title: 'returns the original page failure',
      condition: 'The channel ID is valid and the playlist request fails.',
      expectedResult: 'Returns the same failure object after a single page request.',
    },
    cancelBeforeStart: {
      id: 'unit.handleListChannelPlaylists.cancelBeforeStart',
      title: 'stops before a handle lookup when already cancelled',
      condition: 'The request signal was aborted before the handler was called.',
      expectedResult: 'Rejects with the original abort reason without calling either dependency.',
    },
    cancelLookup: {
      id: 'unit.handleListChannelPlaylists.cancelLookup',
      title: 'prioritizes cancellation as the handle lookup completes',
      condition: 'The signal is aborted when the handle lookup returns a result.',
      expectedResult: 'Rejects with the original abort reason and skips the page request.',
      patterns: {
        success: { label: 'successful lookup', condition: 'The lookup returns the target ID.' },
        failure: { label: 'failed lookup', condition: 'The lookup returns a network error.' },
      },
    },
    cancelPage: {
      id: 'unit.handleListChannelPlaylists.cancelPage',
      title: 'prioritizes cancellation as the page request completes',
      condition: 'The signal is aborted when the playlist request returns a result.',
      expectedResult: 'Rejects with the original abort reason after the single page request.',
      patterns: {
        success: {
          label: 'successful fetch',
          condition: 'The request returns a page with a token.',
        },
        failure: { label: 'failed fetch', condition: 'The request returns a network error.' },
      },
    },
    unexpected: {
      id: 'unit.handleListChannelPlaylists.unexpected',
      title: 'propagates an unexpected rejection',
      condition: 'The handle lookup or playlist request rejects instead of returning a result.',
      expectedResult: 'Rejects with the same exception and makes no further requests.',
      patterns: {
        lookup: { label: 'handle lookup', condition: 'The lookup rejects.' },
        page: {
          label: 'page request',
          condition: 'The lookup succeeds and the page request rejects.',
        },
      },
    },
  },
} as const satisfies CaseSuite
