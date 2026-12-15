import type { CaseSuite } from '#test/cases/types'

/** Check access requirements, store failures, cancellation and concurrent use of channel authorization. */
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
    reuseWriteAccess: {
      id: 'unit.createActiveChannelClientProvider.reuseWriteAccess',
      title: 'reuses cached read-write access for a write request',
      condition:
        'A read request caches an unexpired read-write token and a write requests the same registration.',
      expectedResult:
        'Both requests succeed. The write rereads the registration and uses the cached token without refreshing.',
    },
    commentWriteConnectionRequired: {
      id: 'unit.createActiveChannelClientProvider.commentWriteConnectionRequired',
      title: 'preserves the login instruction for a comment write without a connection',
      condition: 'The write specifies a channel but the store reports no connection.',
      expectedResult: 'Returns the original connection failure (3201) and skips token refresh.',
    },
    commentWriteReadOnly: {
      id: 'unit.createActiveChannelClientProvider.commentWriteReadOnly',
      title: 'requires write access when the requested channel matches',
      condition:
        'The selected channel matches the comment author but refresh grants read-only access.',
      expectedResult: 'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233) after one refresh.',
    },
    commentWriteCachedMismatch: {
      id: 'unit.createActiveChannelClientProvider.commentWriteCachedMismatch',
      title: 'checks the requested channel before reusing cached write access',
      condition:
        'The current channel has a valid write token and the next write specifies another channel.',
      expectedResult: 'Rereads the selection and returns 3237 without another refresh.',
    },
    readOnlyOnFirstWrite: {
      id: 'unit.createActiveChannelClientProvider.readOnlyOnFirstWrite',
      title: 'rejects a first write with a freshly issued read-only token',
      condition:
        'A write starts with no cached token and the refresh returns a valid read-only token.',
      expectedResult:
        'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233) after one refresh. A subsequent read reuses the token.',
    },
    writeRefreshFailure: {
      id: 'unit.createActiveChannelClientProvider.writeRefreshFailure',
      title: 'propagates the refresh failure when writing with cached read-only access',
      condition:
        'A read caches a valid read-only token. The next write attempts to refresh the same registration.',
      expectedResult: 'The write performs one refresh and returns its original failure.',
      patterns: {
        unsupportedScope: {
          label: 'unsupported scope',
          condition: 'No supported YouTube scope was granted (3227).',
        },
        refreshFailed: {
          label: 'refresh failed',
          condition: 'The saved credential could not be verified (3224).',
        },
      },
    },
    commentConnectionRequired: {
      id: 'unit.createActiveChannelClientProvider.commentConnectionRequired',
      title: 'returns the login instruction when no channel is connected for comment reading',
      condition:
        'The selected channel lookup returns AUTH_CONNECTION_REQUIRED with the first login command.',
      expectedResult: 'Returns the original connection failure (3201) and skips token refresh.',
    },
    readOnlyOnFirstCommentRead: {
      id: 'unit.createActiveChannelClientProvider.readOnlyOnFirstCommentRead',
      title: 'reports missing comment access when the first refresh grants read-only access',
      condition:
        'The first comment read receives a verified read-only token, followed by an ordinary read.',
      expectedResult:
        'The comment read returns AUTH_COMMENT_READ_SCOPE_NOT_GRANTED (3236). The ordinary read succeeds with the same token after one refresh in total.',
    },
    reuseCommentAccess: {
      id: 'unit.createActiveChannelClientProvider.reuseCommentAccess',
      title: 'reuses verified read-write access for consecutive comment reads',
      condition:
        'The first comment read receives a verified read-write token. A second comment read uses the same registration before the token expires.',
      expectedResult:
        'Both reads succeed for the selected channel. Each checks the registration, and the two requests share one token refresh.',
    },
    commentRefreshFailure: {
      id: 'unit.createActiveChannelClientProvider.commentRefreshFailure',
      title: 'preserves the original refresh failure on the first comment read',
      condition: 'The first comment read finds the selected channel but cannot refresh its grant.',
      expectedResult: 'Returns the original failure after one refresh attempt.',
      patterns: {
        unsupportedScope: {
          label: 'unsupported scope',
          condition: 'The refresh finds no supported YouTube scope (3227).',
        },
        refreshFailed: {
          label: 'refresh failed',
          condition: 'The token refresh fails (3224).',
        },
      },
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
