import type { CaseSuite } from '#test/cases/types'

/** Check how store failures, cancellation and concurrent requests affect reuse of list authorization. */
export const createActiveChannelClientProviderSuite = {
  testFile: 'test/unit/auth/channelAccess/createActiveChannelClientProvider.test.ts',
  cases: {
    storeUnavailable: {
      id: 'unit.createActiveChannelClientProvider.storeUnavailable',
      title: 'returns a store resolution failure on the request',
      condition: 'The platform has no supported credential store.',
      expectedResult: 'Returns the same failure without reading or refreshing a credential.',
    },
    discardAfterReadFailure: {
      id: 'unit.createActiveChannelClientProvider.discardAfterReadFailure',
      title: 'discards a cached token after a failed read',
      condition: 'A valid access token is cached and the next read fails.',
      expectedResult:
        'Returns the same failure, then refreshes when a later read reports the original grant.',
      patterns: {
        locked: { label: 'locked store', condition: 'The store reports that it is locked.' },
        missing: { label: 'no registration', condition: 'The account requires login.' },
        revoking: { label: 'revocation in progress', condition: 'Revocation has started.' },
      },
    },
    refreshFailure: {
      id: 'unit.createActiveChannelClientProvider.refreshFailure',
      title: 'propagates a refresh failure after a channel switch',
      condition:
        'A second grant is selected and Google rejects its token. The first grant is selected again.',
      expectedResult: 'Returns the original rejection and refreshes the first grant again.',
    },
    expiredAtRelease: {
      id: 'unit.createActiveChannelClientProvider.expiredAtRelease',
      title: 'rejects a token that expired at lock release',
      condition: 'A refresh returns when the clock has reached the known expiration time.',
      expectedResult:
        'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) and refreshes on the next request.',
    },
    lateRefresh: {
      id: 'unit.createActiveChannelClientProvider.lateRefresh',
      title: 'prevents a late refresh from replacing newer cache state',
      condition: 'The first request finishes its refresh after a second request has completed.',
      expectedResult: 'The first request can finish, and the new channel keeps its cached token.',
      patterns: {
        switch: {
          label: 'changed channel',
          condition: 'The second request refreshed the newly selected channel.',
        },
        locked: {
          label: 'locked store',
          condition: 'The second request found a locked store.',
          expectedResult: 'The first request can finish, and the next request must refresh again.',
        },
      },
    },
    cancelBeforeRead: {
      id: 'unit.createActiveChannelClientProvider.cancelBeforeRead',
      title: 'preserves an existing cancellation',
      condition: 'The request is already cancelled when the provider is called.',
      expectedResult: 'Rejects with the original reason and skips reading and refreshing.',
    },
    cancelDuringRead: {
      id: 'unit.createActiveChannelClientProvider.cancelDuringRead',
      title: 'preserves cancellation while reading the current grant',
      condition: 'The caller cancels before the asynchronous read returns.',
      expectedResult: 'Rejects with the original reason and skips refreshing.',
      patterns: {
        found: { label: 'successful read', condition: 'The reader returns a grant.' },
        locked: { label: 'failed read', condition: 'The reader returns a store failure.' },
      },
    },
    cancelDuringRefresh: {
      id: 'unit.createActiveChannelClientProvider.cancelDuringRefresh',
      title: 'preserves cancellation before using the refresh outcome',
      condition: 'The refresh receives the caller signal and completes after cancellation.',
      expectedResult: 'Rejects with the original reason and refreshes again on the next request.',
      patterns: {
        updated: { label: 'successful refresh', condition: 'The refresh returns an access token.' },
        rejected: { label: 'failed refresh', condition: 'The refresh returns a rejected grant.' },
      },
    },
  },
} as const satisfies CaseSuite
