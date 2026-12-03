import type { CaseSuite } from '#test/cases/types'

/** Trace authorization, page retrieval and final channel validation for playlist items. */
export const handleListPlaylistItemsSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/handleListPlaylistItems.test.ts',
  cases: {
    match: {
      id: 'unit.handleListPlaylistItems.match',
      title: 'delegates a normalized filtered request to candidate search',
      condition:
        'A playlist URL is searched by a video URL, an invalid string and the same video ID.',
      expectedResult:
        'Passes the normalized playlist, one unique video and the input error with the same client, read provider and signal. Returns the search result directly and skips ordinary pagination.',
      patterns: {
        success: { label: 'success', condition: 'Candidate search succeeds.' },
        failure: { label: 'failure', condition: 'Candidate search fails.' },
      },
    },
    invalidMatchPlaylist: {
      id: 'unit.handleListPlaylistItems.invalidMatchPlaylist',
      title: 'rejects a malformed search playlist before fetching or acquiring a client',
      condition: 'A search request contains a playlist page URL without a list parameter.',
      expectedResult:
        'Returns error 2007 and invokes neither candidate search nor ordinary pagination or channel authorization.',
    },
    empty: {
      id: 'unit.handleListPlaylistItems.empty',
      title: 'returns an empty first page using the API key and default request size',
      condition:
        'The first request omits the page size and the requested playlist contains no items.',
      expectedResult:
        'Fetches once with the API-key client, request signal and size 50, then returns an empty page with the normalized playlist ID and a null cursor. The authorization provider and channel confirmation are never called.',
      patterns: {
        id: { label: 'raw ID', condition: 'The first request contains a playlist ID.' },
        url: {
          label: 'shared URL',
          condition: 'The first request contains the playlist page URL with a sharing parameter.',
        },
      },
    },
    continuation: {
      id: 'unit.handleListPlaylistItems.continuation',
      title: 'uses the public cursor to continue with the original request settings',
      condition:
        'One video occurs at positions 1 and 3 with distinct entry IDs. Another row has unknown IDs and position. The client passes the returned cursor alone.',
      expectedResult:
        'Keeps all four fields on each row in order. The cursor carries a null channel ID, the playlist ID, size and token. Both pages use the API-key client without OAuth or channel confirmation. The empty final page still identifies the playlist.',
    },
    oauthFallback: {
      id: 'unit.handleListPlaylistItems.oauthFallback',
      title: 'retries an eligible first page once with OAuth and continues with the same channel',
      condition:
        'The API key cannot access a playlist by its URL. The selected channel can read it, and a second page is available.',
      expectedResult:
        'The API key and OAuth client request the same normalized playlist and page size, in that order. The handler confirms OAuth success and emits a channel-bound cursor. The next page uses only that channel and is also confirmed.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'The first request returns 3206 with the access-denied reason.',
        },
        missing: {
          label: 'playlist not found',
          condition: 'The first request returns 3206 with the not-found reason.',
        },
      },
    },
    firstPageFailure: {
      id: 'unit.handleListPlaylistItems.firstPageFailure',
      title: 'returns the original first-page failure after one API-key request',
      condition:
        'The first attempt fails for a reason that a channel authorization cannot resolve.',
      expectedResult:
        'The handler returns the same failure object. Neither the authorization provider nor channel confirmation is called.',
      patterns: {
        unsupported: {
          label: 'unsupported list',
          condition: 'The result is 3206 with reason unsupported and HTTP 403.',
        },
        invalidKey: { label: 'invalid API key', condition: 'YouTube rejects the API key.' },
        restriction: {
          label: 'API restriction',
          condition: 'The API refuses the configured credentials with HTTP 403.',
        },
        quota: { label: 'quota exhausted', condition: 'The API project exceeds its quota.' },
        timeout: { label: 'timeout', condition: 'The API request times out.' },
        network: { label: 'network error', condition: 'The SDK cannot reach the API.' },
      },
    },
    apiKeyContinuation: {
      id: 'unit.handleListPlaylistItems.apiKeyContinuation',
      title: 'follows an API-key cursor through the final page',
      condition:
        'A playlist-items cursor with a null channel ID leads to another page. The next request uses its returned cursor.',
      expectedResult:
        'Both fetches use the same API-key client, playlist ID, size and their respective tokens. The returned cursor retains a null channel ID, and the final cursor is null. Authorization and channel confirmation are never called.',
    },
    apiKeyContinuationFailure: {
      id: 'unit.handleListPlaylistItems.apiKeyContinuationFailure',
      title: 'returns the original failure when an API-key continuation becomes inaccessible',
      condition: 'A request to continue an API-key listing returns PLAYLIST_UNAVAILABLE.',
      expectedResult:
        'Returns the original failure after a single API-key request. OAuth and channel confirmation are never called.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'The API returns HTTP 403 with the access-denied reason.',
        },
        missing: {
          label: 'playlist not found',
          condition: 'The API returns HTTP 404 with the not-found reason.',
        },
      },
    },
    apiKeyCancellation: {
      id: 'unit.handleListPlaylistItems.apiKeyCancellation',
      title: 'honors cancellation when an API-key page request settles',
      condition: 'The request is cancelled as the API-key fetch resolves.',
      expectedResult:
        'Rejects with the original abort reason after one API-key request without invoking OAuth or confirming the channel.',
      patterns: {
        success: {
          label: 'page received',
          condition: 'The fetch returns a page with a next token.',
        },
        failure: {
          label: 'access denied',
          condition: 'The fetch returns a playlist access failure.',
        },
        initialSuccess: {
          label: 'first page received',
          condition: 'The first API-key request succeeds as the signal aborts.',
        },
        initialFailure: {
          label: 'first page denied',
          condition:
            'The first API-key request returns an eligible access failure as the signal aborts.',
        },
      },
    },
    invalidPlaylist: {
      id: 'unit.handleListPlaylistItems.invalidPlaylist',
      title: 'rejects a playlist page URL without a list ID',
      condition: 'The first request specifies a playlist page without its list query parameter.',
      expectedResult:
        'Returns code 2007 before requesting authorization, fetching a page or confirming the channel.',
    },
    invalidCursor: {
      id: 'unit.handleListPlaylistItems.invalidCursor',
      title: 'rejects an invalid cursor before fetching or confirming',
      condition: 'A request includes a cursor that cannot continue this tool.',
      expectedResult: 'Returns code 2008 without fetching a page or confirming the channel.',
      patterns: {
        malformed: {
          label: 'malformed cursor',
          condition: 'The encoding is invalid.',
          expectedResult: 'Returns 2008 without authorization, retrieval or confirmation.',
        },
        channel: {
          label: 'different channel',
          condition: 'The cursor belongs to another channel.',
          expectedResult:
            'Reads the selected channel once and returns 2008 before retrieval or confirmation.',
        },
        tool: {
          label: 'different tool',
          condition: 'The cursor belongs to the list of owned playlists.',
          expectedResult: 'Returns 2008 without authorization, retrieval or confirmation.',
        },
      },
    },
    authorizationFailure: {
      id: 'unit.handleListPlaylistItems.authorizationFailure',
      title: 'returns the original authorization failure',
      condition: 'The API key cannot find the playlist and the credential store is locked.',
      expectedResult:
        'Returns the original store failure after one API-key request and one authorization call. No OAuth page is fetched or confirmed.',
    },
    connectionRequired: {
      id: 'unit.handleListPlaylistItems.connectionRequired',
      title: 'returns the login guidance after an eligible first-page failure',
      condition: 'The API key cannot find the playlist and there is no Google connection.',
      expectedResult:
        'Returns the original connection-required result with its login command. No OAuth page is fetched or confirmed.',
    },
    pageFailure: {
      id: 'unit.handleListPlaylistItems.pageFailure',
      title: 'returns the original page failure',
      condition:
        'The API key receives 3206 with the not-found reason and the OAuth attempt returns 3206 with the access-denied reason.',
      expectedResult:
        'Returns the OAuth failure unchanged after two fetches without confirming or trying again.',
    },
    oauthQuota: {
      id: 'unit.handleListPlaylistItems.oauthQuota',
      title: 'preserves a quota failure from the OAuth attempt',
      condition: 'The API key cannot find the playlist and the OAuth attempt exhausts the quota.',
      expectedResult:
        'Returns the OAuth quota failure unchanged after two fetches without confirming or trying again.',
    },
    confirmationFailure: {
      id: 'unit.handleListPlaylistItems.confirmationFailure',
      title: 'withholds a fetched page when final confirmation fails',
      condition:
        'After the API-key attempt is denied, the OAuth page is fetched successfully but the final channel check fails.',
      expectedResult: 'Returns only the original failure result.',
      patterns: {
        changed: { label: 'channel switched', condition: 'Another channel is now selected.' },
        revoking: { label: 'revocation started', condition: 'Disconnection is in progress.' },
      },
    },
    cancelBeforeStart: {
      id: 'unit.handleListPlaylistItems.cancelBeforeStart',
      title: 'stops before authorization when already cancelled',
      condition: 'The request signal has been aborted before the handler starts.',
      expectedResult: 'Rejects with the exact abort reason without calling any dependency.',
    },
    cancelDuring: {
      id: 'unit.handleListPlaylistItems.cancelDuring',
      title: 'prioritizes cancellation at each asynchronous boundary',
      condition:
        'After access is denied with the API key, the signal is aborted while an OAuth operation returns a failure.',
      expectedResult: 'Rejects with the exact abort reason and skips all later operations.',
      patterns: {
        authorize: { label: 'authorization', condition: 'Authorization returns the failure.' },
        fetch: { label: 'page retrieval', condition: 'The page request returns the failure.' },
        confirm: {
          label: 'channel confirmation',
          condition: 'The final channel check returns the failure.',
        },
      },
    },
    unexpected: {
      id: 'unit.handleListPlaylistItems.unexpected',
      title: 'propagates an unexpected rejection',
      condition: 'The fetch operation rejects with a TypeError.',
      expectedResult: 'Rejects with the same exception without confirming the channel.',
    },
  },
} as const satisfies CaseSuite
