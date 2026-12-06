import type { CaseSuite } from '#test/cases/types'

/** Resolve a public channel handle using the SDK with an API key or OAuth. */
export const fetchChannelIdForHandleSuite = {
  testFile: 'test/integration/youtubeDataApi/channels/fetchChannelIdForHandle.test.ts',
  cases: {
    request: {
      id: 'integration.fetchChannelIdForHandle.request',
      title: 'resolves a Japanese handle with one API-key request',
      condition: 'The first channels page contains one valid ID and reports one result.',
      expectedResult:
        'Sends one GET with the exact handle, key, ID part, two-result limit and lookup fields, omits the authorization header, and returns the ID.',
    },
    oauthRequest: {
      id: 'integration.fetchChannelIdForHandle.oauthRequest',
      title: 'resolves the same Japanese handle with one OAuth request',
      condition:
        'The selected channel has an OAuth access token and the handle has one matching ID.',
      expectedResult:
        'Sends one GET with the handle lookup parameters and a bearer token, omits the API key, and returns the same ID as the API-key lookup.',
    },
    oauthUnauthorized: {
      id: 'integration.fetchChannelIdForHandle.oauthUnauthorized',
      title: 'classifies an unauthorized OAuth handle lookup',
      condition: 'The upstream endpoint returns HTTP 401 to the OAuth client.',
      expectedResult:
        'Returns HTTP error 3003 with status 401 and no API-key guidance after one request.',
    },
    oauthNoMatch: {
      id: 'integration.fetchChannelIdForHandle.oauthNoMatch',
      title: 'reports an unavailable channel after an empty OAuth lookup',
      condition: 'The upstream endpoint returns an empty items array with a zero count.',
      expectedResult: 'Returns PUBLIC_CHANNEL_UNAVAILABLE (3235) after one request.',
    },
    noMatch: {
      id: 'integration.fetchChannelIdForHandle.noMatch',
      title: 'reports an unavailable channel after a complete empty lookup',
      condition: 'The response contains no channels and reports a total of zero.',
      expectedResult: 'Returns 3235 with the not-found guidance after one request.',
    },
    zeroCountWithoutItems: {
      id: 'integration.fetchChannelIdForHandle.zeroCountWithoutItems',
      title: 'recognizes the zero-count response for an unregistered handle',
      condition:
        'The endpoint returns HTTP 200 with only pageInfo.totalResults set to zero and omits the items array.',
      expectedResult:
        'Returns PUBLIC_CHANNEL_UNAVAILABLE (3235) with the not-found guidance after one channels request.',
    },
    invalidLookup: {
      id: 'integration.fetchChannelIdForHandle.invalidLookup',
      title: 'propagates an invalid public channel lookup result',
      condition: 'The endpoint responds with HTTP 200 and a JSON body.',
      expectedResult: 'Returns response error 3006 after one request.',
      patterns: {
        missingItems: {
          label: 'missing items and count',
          condition: 'The response is an empty object with neither items nor a zero result count.',
        },
        multiple: { label: 'multiple channels', condition: 'The response contains two channels.' },
        invalidId: { label: 'malformed channel ID', condition: 'One item has an invalid ID.' },
        nextPage: { label: 'additional page', condition: 'A valid channel has a next page token.' },
        conflictingCount: {
          label: 'conflicting count',
          condition: 'The page is empty but the total count is one.',
        },
      },
    },
    channelUnavailable: {
      id: 'integration.fetchChannelIdForHandle.channelUnavailable',
      title: 'reports why the channel for a handle is unavailable',
      condition: 'YouTube rejects the handle lookup and includes a private upstream message.',
      expectedResult:
        'Returns 3235 with only the corresponding public reason and message, with no cause, after one channels request.',
      patterns: {
        notFound: { label: 'channel not found', condition: 'HTTP 404 carries channelNotFound.' },
        closed: { label: 'closed channel', condition: 'HTTP 403 carries channelClosed.' },
        suspended: { label: 'suspended channel', condition: 'HTTP 403 carries channelSuspended.' },
      },
    },
    http: {
      id: 'integration.fetchChannelIdForHandle.http',
      title: 'classifies a failed public channel request',
      condition: 'The HTTP error includes a private upstream message.',
      expectedResult: 'Returns the public error and HTTP status after one request with no cause.',
      patterns: {
        unauthorized: {
          label: 'invalid API key',
          condition: 'The endpoint returns HTTP 401.',
          expectedResult: 'Returns authentication error 3008.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 carries the quotaExceeded reason.',
          expectedResult: 'Returns quota error 3007.',
        },
        unavailable: {
          label: 'service unavailable',
          condition: 'The endpoint returns HTTP 503.',
          expectedResult: 'Returns API error 3010 without retrying.',
        },
      },
    },
    invalidJson: {
      id: 'integration.fetchChannelIdForHandle.invalidJson',
      title: 'propagates an unreadable successful response',
      condition: 'The endpoint returns HTTP 200 with incomplete JSON.',
      expectedResult: 'Returns body error 3004 after one request with no cause.',
    },
    network: {
      id: 'integration.fetchChannelIdForHandle.network',
      title: 'omits the transport exception when the connection fails',
      condition: 'The endpoint closes the socket before sending response headers.',
      expectedResult: 'Returns network error 3002 with no cause and no retry.',
    },
    redirect: {
      id: 'integration.fetchChannelIdForHandle.redirect',
      title: 'refuses to follow a channel lookup redirect',
      condition: 'The endpoint returns HTTP 307 with a different path.',
      expectedResult: 'Returns network error 3002 and contacts only the original path.',
    },
    alreadyAborted: {
      id: 'integration.fetchChannelIdForHandle.alreadyAborted',
      title: 'cancels a public channel lookup before sending',
      condition: 'The signal is already aborted.',
      expectedResult: 'Rejects with the original reason and sends zero requests.',
    },
    abortedDuringRequest: {
      id: 'integration.fetchChannelIdForHandle.abortedDuringRequest',
      title: 'propagates cancellation after sending the channel lookup',
      condition: 'The signal aborts when the endpoint receives the request.',
      expectedResult: 'Rejects with the original reason after one request.',
    },
  },
} as const satisfies CaseSuite
