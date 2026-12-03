import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the playlist items tool. */
export const registerListPlaylistItemsSuite = {
  testFile: 'test/integration/tools/listPlaylistItems/registerListPlaylistItems.test.ts',
  cases: {
    definition: {
      id: 'integration.registerListPlaylistItems.definition',
      title: 'publishes the read-only playlist items tool before Google is connected',
      condition: 'An MCP client lists the registered tools.',
      expectedResult:
        'The tool explains public reading without login, the eligible first-page OAuth retry, and how pagination preserves authentication, publishes the regular page, filtered and cursor inputs, and declares separate outputs for a page and a complete search with inputErrors, and does not start the runner or read authorization.',
    },
    pages: {
      id: 'integration.registerListPlaylistItems.pages',
      title: 'reads ordered playlist items using the returned cursor',
      condition:
        'The client requests a playlist with page size three, then passes only the returned cursor.',
      expectedResult:
        'Both results have exactly three page keys and four keys per row in structured content and JSON text. The repeated video keeps its two entry IDs. Position zero becomes one, and missing entry IDs and positions become null independently. Both HTTP requests use only the API key and the specified playlist and page size. The runner signal reaches the fetch and the active channel is never read or confirmed.',
      patterns: {
        id: { label: 'raw ID', condition: 'The first call specifies the playlist ID.' },
        url: {
          label: 'playlist URL',
          condition:
            'The first call specifies a YouTube playlist page URL with a sharing parameter.',
        },
      },
    },
    oauthFallback: {
      id: 'integration.registerListPlaylistItems.oauthFallback',
      title: 'reads the same first page once with OAuth and keeps OAuth for the continuation',
      condition: 'The API key cannot access page one but the active channel can.',
      expectedResult:
        'The first MCP call issues a key request and one bearer request for the same playlist and page size without a page token. The returned cursor reads the next page using only the bearer token. Each OAuth read resolves and confirms the active channel once.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'Google returns HTTP 403 with playlistItemsNotAccessible.',
        },
        missing: {
          label: 'playlist not found',
          condition: 'Google returns HTTP 404 with playlistNotFound.',
        },
      },
    },
    cursorAuthentication: {
      id: 'integration.registerListPlaylistItems.cursorAuthentication',
      title: 'continues through MCP with the credentials recorded in the cursor',
      condition:
        'The client submits a version 1 playlist cursor for page two and follows the returned cursor to page three.',
      expectedResult:
        'Both SDK requests preserve the playlist ID and size and use the expected page token. The response keeps the original channel ID in the next cursor and returns a null cursor on the final page.',
      patterns: {
        apiKey: {
          label: 'API-key cursor',
          condition: 'The cursor channel ID is null.',
          expectedResult:
            'Each HTTP request uses the API key without a bearer token. Neither request reads or confirms the active channel.',
        },
        legacyOAuth: {
          label: 'v1.0.0 OAuth cursor',
          condition: 'The cursor uses the v1.0.0 format and identifies the selected channel.',
          expectedResult:
            'Each HTTP request uses the bearer token without an API key. Both requests resolve and confirm the active channel.',
        },
      },
    },
    invalidInput: {
      id: 'integration.registerListPlaylistItems.invalidInput',
      title: 'rejects invalid input before reading authorization',
      condition: 'The client calls with arguments outside the published input schema.',
      expectedResult:
        'The SDK reports an input validation error without calling the runner, reading authorization or sending any HTTP request.',
      patterns: {
        missing: { label: 'missing input', condition: 'The input object is empty.' },
        sizeAlone: { label: 'page size alone', condition: 'Only a page size is present.' },
        playlistAndCursor: {
          label: 'playlist and cursor',
          condition: 'The playlist and cursor are both present.',
        },
        sizeAndCursor: {
          label: 'page size and cursor',
          condition: 'The continuation includes a page size.',
        },
        size: { label: 'invalid page size', condition: 'The initial page size exceeds 50.' },
        extra: { label: 'unknown property', condition: 'The initial input includes a channel ID.' },
        matchOnly: { label: 'missing playlist', condition: 'The match array has no playlist.' },
        emptyMatch: { label: 'empty match', condition: 'The match array contains no references.' },
        longMatch: {
          label: 'too many references',
          condition: 'The match array contains eleven references.',
        },
        scalarMatch: {
          label: 'non-array match',
          condition: 'The match value is a single video ID string.',
        },
        invalidMatchElement: {
          label: 'non-string reference',
          condition: 'The match array contains a number after a valid ID.',
        },
        matchAndSize: {
          label: 'match and size',
          condition: 'The playlist and match inputs include pageSize.',
        },
        matchAndCursor: {
          label: 'match and cursor',
          condition: 'A continuation cursor is accompanied by match.',
        },
      },
    },
    matchPrivate: {
      id: 'integration.registerListPlaylistItems.matchPrivate',
      title: 'returns all selected video entries and input errors for a private playlist',
      condition:
        'The input repeats a video by URL and ID and includes another video and an invalid string. The first API-key request is denied and OAuth can read both videos.',
      expectedResult:
        'The successful MCP result and JSON text contain both entries in one-based playlist order, a null cursor, and only the original invalid string with its public code and message. One API-key request and two OAuth requests are sent. Read authorization and final confirmation run once.',
    },
    matchEmpty: {
      id: 'integration.registerListPlaylistItems.matchEmpty',
      title: 'returns an empty successful search and reports individual invalid references',
      condition: 'An MCP client asks for matching entries and there are no matching rows.',
      expectedResult:
        'The structured result and JSON text contain an empty items array, a null cursor and inputErrors. Authorization is not read.',
      patterns: {
        allInvalid: {
          label: 'one invalid input',
          condition: 'The one-element match array contains an invalid string.',
          expectedResult:
            'The successful result includes the original input and public error 2001. No HTTP request or authorization read occurs.',
        },
        mixed: {
          label: 'valid and invalid',
          condition: 'One invalid string and one valid video ID are supplied.',
          expectedResult:
            'One HTTP request is sent. The successful result includes the invalid input and error 2001; the valid video has no matching rows.',
        },
        valid: {
          label: 'ten valid references',
          condition: 'The maximum ten references all identify the same video.',
          expectedResult:
            'The call is accepted, sends one HTTP request and returns empty items and inputErrors with a null cursor.',
        },
      },
    },
    matchInterrupted: {
      id: 'integration.registerListPlaylistItems.matchInterrupted',
      title: 'reports a search failure without returning a partial page',
      condition:
        'The first page has a candidate and a continuation token. The next HTTP request fails.',
      expectedResult:
        'MCP returns isError with the public network error 3002 in one text block and no structured content. Two API-key requests and no authorization reads occur.',
    },
    matchInvalidPlaylist: {
      id: 'integration.registerListPlaylistItems.matchInvalidPlaylist',
      title: 'validates the playlist before returning errors for invalid match inputs',
      condition:
        'An invalid playlist string accompanies a one-element match array containing an invalid reference.',
      expectedResult:
        'The MCP call fails with 2007 and no structured content. Neither Google authorization nor YouTube is requested.',
    },
    reconnect: {
      id: 'integration.registerListPlaylistItems.reconnect',
      title: 'reads an empty list on the same connection after Google login',
      condition:
        'The key cannot read the playlist. The client requests it before and after authorization is available.',
      expectedResult:
        'The first call returns login guidance and code 3201 after one key request. The retry attempts the key and then reads the empty page using OAuth and the default size.',
    },
    keyFailure: {
      id: 'integration.registerListPlaylistItems.keyFailure',
      title: 'returns the original API-key error without trying OAuth',
      condition:
        'Google rejects the initial API-key request for a reason that does not identify an inaccessible or missing playlist.',
      expectedResult:
        'One key request is sent, no active channel is read or confirmed, and the MCP error carries the original code.',
      patterns: {
        forbidden: {
          label: 'generic permission failure',
          condition: 'HTTP 403 carries forbidden.',
          expectedResult: 'Returns 3009.',
        },
        genericNotFound: {
          label: 'generic missing resource',
          condition: 'HTTP 404 carries notFound.',
          expectedResult: 'Returns 3003.',
        },
        quota: {
          label: 'quota exceeded',
          condition: 'HTTP 403 carries quotaExceeded.',
          expectedResult: 'Returns 3007.',
        },
        invalidKey: {
          label: 'invalid key',
          condition: 'HTTP 400 carries keyInvalid.',
          expectedResult: 'Returns 3008.',
        },
      },
    },
    unavailable: {
      id: 'integration.registerListPlaylistItems.unavailable',
      title:
        'retains the unavailable playlist reason internally and returns the fixed public message',
      condition:
        'The Google HTTP response includes a playlist error reason and a private diagnostic.',
      expectedResult:
        'The first request uses the API key. Eligible failures trigger exactly one bearer request for the same page. An unsupported playlist returns immediately. The handler passes the status and classified reason to the runner. The MCP response contains only the error flag and a text block with the fixed message and code 3206.',
      patterns: {
        accessDenied: {
          label: 'access denied',
          condition: 'Google returns HTTP 403 with playlistItemsNotAccessible.',
          expectedResult: 'The internal reason is access-denied.',
        },
        notFound: {
          label: 'playlist not found',
          condition: 'Google returns HTTP 404 with playlistNotFound.',
          expectedResult: 'The internal reason is not-found.',
        },
        unsupported: {
          label: 'unsupported playlist',
          condition: 'Google returns HTTP 403 with watchLaterNotAccessible.',
          expectedResult: 'The internal reason is unsupported.',
        },
      },
    },
    invalidOutput: {
      id: 'integration.registerListPlaylistItems.invalidOutput',
      title: 'rejects an item carrying an unexpected playlist ID',
      condition:
        'The page retrieval returns a row with the normal fields and a playlistId property.',
      expectedResult:
        'The SDK rejects the successful page because only the page itself may carry the playlist ID.',
    },
    cancellation: {
      id: 'integration.registerListPlaylistItems.cancellation',
      title: 'forwards client cancellation to playlist item retrieval',
      condition: 'The client aborts its request after item retrieval starts.',
      expectedResult:
        'The client request rejects and the runner and initial API-key fetch observe the same aborted request signal without reading the active channel.',
    },
  },
} as const satisfies CaseSuite
