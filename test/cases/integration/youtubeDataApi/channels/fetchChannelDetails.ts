import type { CaseSuite } from '#test/cases/types'

/** Requests observed at a local endpoint using the YouTube SDK. */
export const fetchChannelDetailsSuite = {
  testFile: 'test/integration/youtubeDataApi/channels/fetchChannelDetails.test.ts',
  cases: {
    batch: {
      id: 'integration.fetchChannelDetails.batch',
      title: 'sends a single public request for fifty IDs',
      condition: 'A batch contains fifty distinct IDs without translation settings.',
      expectedResult:
        'One API key request uses only the ID filter, public fields and original text. All IDs map to their rows.',
    },
    handle: {
      id: 'integration.fetchChannelDetails.handle',
      title: 'gets translations by handle without language requests',
      condition:
        'A normalized handle selects one channel with two translated titles and descriptions disabled.',
      expectedResult:
        'One public request asks for translations, omits the original description and reads only the titles.',
    },
    mine: {
      id: 'integration.fetchChannelDetails.mine',
      title: 'uses a single authorized owner request',
      condition: 'The client has a read token and requests translations.',
      expectedResult:
        'The request uses only mine, includes owner fields and returns public and private data together.',
    },
    invalid: {
      id: 'integration.fetchChannelDetails.invalid',
      title: 'guards the request size and uniqueness',
      condition: 'The caller supplies an invalid ID batch.',
      expectedResult: 'The request rejects with a range error without sending anything.',
      patterns: {
        empty: {
          label: 'empty',
          condition: 'No IDs are supplied.',
        },
        duplicate: {
          label: 'duplicate',
          condition: 'An ID is repeated.',
        },
        over: {
          label: 'too many',
          condition: 'There are 51 different IDs.',
        },
      },
    },
    http: {
      id: 'integration.fetchChannelDetails.http',
      title: 'classifies the HTTP failure by authentication method',
      condition: 'The API declines a channels.list request with a channelNotFound reason.',
      expectedResult: 'The failure carries no data and the SDK makes one attempt.',
      patterns: {
        key: {
          label: 'public',
          condition: 'The request uses the API key.',
          expectedResult: 'The public request returns failure 3235.',
        },
        token: {
          label: 'owner',
          condition: 'The request uses OAuth.',
          expectedResult: 'The owner request keeps the HTTP failure (3003).',
        },
      },
    },
    cancel: {
      id: 'integration.fetchChannelDetails.cancel',
      title: 'propagates an in-flight cancellation',
      condition: 'The request is aborted at the local endpoint.',
      expectedResult: 'The call rejects with the original reason and does not retry.',
    },
  },
} as const satisfies CaseSuite
