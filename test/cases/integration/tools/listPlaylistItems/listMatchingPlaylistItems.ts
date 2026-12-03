import type { CaseSuite } from '#test/cases/types'

/** Exercise filtered playlist reads through the actual SDK with a fixture HTTP transport. */
export const listMatchingPlaylistItemsSuite = {
  testFile: 'test/integration/tools/listPlaylistItems/listMatchingPlaylistItems.test.ts',
  cases: {
    publicPages: {
      id: 'integration.listMatchingPlaylistItems.publicPages',
      title: 'collects all public occurrences in playlist order',
      condition:
        'The inputs identify one video by ID and URL, an invalid reference, and a second video. Twelve occurrences of the first video span two pages and the second video is between them.',
      expectedResult:
        'Makes exactly three API-key GET requests in video and page order without reading authorization. Returns all thirteen entries in playlist order with one-based positions, one input error and a null cursor.',
    },
    emptyFirst: {
      id: 'integration.listMatchingPlaylistItems.emptyFirst',
      title: 'keeps using the API key after an empty first video',
      condition: 'Both valid videos have no matching entries.',
      expectedResult:
        'Reads each video once with the API key, avoids authorization and returns an empty items array, empty inputErrors and a null cursor.',
    },
    privatePages: {
      id: 'integration.listMatchingPlaylistItems.privatePages',
      title: 'retries the first page once and finishes with the same OAuth client',
      condition:
        'The first API-key request fails. The first OAuth page has no rows and has a next page token. A later video occurs earlier in the playlist.',
      expectedResult:
        'Obtains read authorization once. Exactly one OAuth GET reads each page, including the retried first page. After the final GET the active channel is confirmed once. Both entries are returned in playlist order.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'The first response is 403 playlistItemsNotAccessible.',
        },
        missing: {
          label: 'playlist not found',
          condition: 'The first response is 404 playlistNotFound.',
        },
      },
    },
    keyFailure: {
      id: 'integration.listMatchingPlaylistItems.keyFailure',
      title: 'propagates an ineligible API-key failure',
      condition: 'The first API-key request fails before any candidates are returned.',
      expectedResult: 'Stops after one GET with no result data and does not request authorization.',
      patterns: {
        quota: {
          label: 'quota exceeded',
          condition: 'The response is 403 quotaExceeded.',
          expectedResult:
            'Returns 3007 without result data after one key GET and no authorization read.',
        },
        key: {
          label: 'invalid key',
          condition: 'The response is 400 keyInvalid.',
          expectedResult:
            'Returns 3008 without result data after one key GET and no authorization read.',
        },
      },
    },
    continuationFailure: {
      id: 'integration.listMatchingPlaylistItems.continuationFailure',
      title: 'discards a partial video when a continuation fails',
      condition:
        'The first video returns a matching row and a YouTube page token; its second request fails.',
      expectedResult:
        'Sends exactly two GET requests for the same video using the API key. Discards the first page and does not request authorization or start the second video.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'The continuation returns 403 playlistItemsNotAccessible (3206).',
        },
        token: {
          label: 'invalid upstream token',
          condition: 'The continuation returns 400 invalidPageToken (3006).',
        },
        network: {
          label: 'network failure',
          condition: 'The SDK transport rejects the continuation (3002).',
        },
      },
    },
    laterPrivateFailure: {
      id: 'integration.listMatchingPlaylistItems.laterPrivateFailure',
      title: 'does not change authentication again on a later video',
      condition:
        'A missing playlist on the first API-key request selects OAuth. The first video succeeds and the second video returns 403 playlistItemsNotAccessible.',
      expectedResult:
        'Returns 3206 without result data after one key GET and two bearer GETs. Authorization is read once and selection is not confirmed.',
    },
    collisions: {
      id: 'integration.listMatchingPlaylistItems.collisions',
      title: 'rejects a collision between two different videos',
      condition:
        'Two successful API-key requests each return an individually valid entry for the requested video.',
      expectedResult:
        'Returns 3006 without any result data, after one GET per video and without requesting authorization.',
      patterns: {
        item: {
          label: 'duplicate entry ID',
          condition: 'The entries have the same ID but different positions.',
        },
        position: {
          label: 'duplicate playlist position',
          condition: 'The entries have different IDs but the same position.',
        },
      },
    },
    channelChanged: {
      id: 'integration.listMatchingPlaylistItems.channelChanged',
      title: 'rejects all matches when the selected channel changes',
      condition:
        'The first API-key request is denied, two OAuth pages succeed, and the final selection check fails.',
      expectedResult:
        'Returns 3210 without result data. Authorization is read once and the check runs only after the last GET.',
    },
  },
} as const satisfies CaseSuite
