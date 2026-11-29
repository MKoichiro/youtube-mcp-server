import type { CaseSuite } from '#test/cases/types'

/** Verify that refreshing the current authorization preserves concurrent channel selection or disconnection. */
export const refreshActiveChannelAuthorizationSuite = {
  testFile: 'test/integration/auth/channelAccess/refreshActiveChannelAuthorization.test.ts',
  cases: {
    noRotation: {
      id: 'integration.refreshActiveChannelAuthorization.noRotation',
      title: 'retains the saved grant without rewriting the store',
      condition: 'Google returns a new access token without changing the refresh token.',
      expectedResult:
        'Reads the record once and returns the original authorization, verified access and an unknown expiry without a write.',
      patterns: {
        omitted: {
          label: 'omitted token',
          condition: 'The response omits refresh_token and grants read-only access.',
        },
        unchanged: {
          label: 'unchanged token',
          condition: 'The response contains the stored token and grants read-only access.',
        },
        writeAccess: {
          label: 'write access with unchanged token',
          condition: 'The response contains the stored refresh token and grants read-write access.',
          expectedResult:
            'Returns readWrite with the original authorization and makes no store write.',
        },
      },
    },
    rotate: {
      id: 'integration.refreshActiveChannelAuthorization.rotate',
      title: 'updates only the active grant in the latest record',
      condition:
        'The other channel was renamed, moved and authorized again before the lock was acquired.',
      expectedResult:
        'Returns the new authorization, readOnly access and expiry, replaces only the active token and preserves the other registration.',
    },
    changedGrant: {
      id: 'integration.refreshActiveChannelAuthorization.changedGrant',
      title: 'rejects an outdated authorization for the same channel',
      condition: 'The selected channel ID still matches the request.',
      expectedResult: 'Returns AUTH_REGISTRATION_CHANGED (3210) before any HTTP request or write.',
      patterns: {
        token: {
          label: 'new refresh token',
          condition: 'The selected registration has a replacement refresh token.',
        },
        clientId: {
          label: 'new client ID',
          condition: 'The saved OAuth client ID changed.',
        },
        clientSecret: {
          label: 'new client secret',
          condition: 'The saved OAuth client secret changed.',
        },
      },
    },
    noRegistration: {
      id: 'integration.refreshActiveChannelAuthorization.noRegistration',
      title: 'reports missing registration after acquiring the lock',
      condition: 'The channel is no longer registered when the record is read.',
      expectedResult:
        'Returns AUTH_CONNECTION_REQUIRED (3201) with the corresponding login command before sending or writing.',
      patterns: {
        missing: {
          label: 'missing record',
          condition: 'The record no longer exists.',
        },
        empty: {
          label: 'empty channel list',
          condition: 'The client settings remain.',
        },
      },
    },
    collision: {
      id: 'integration.refreshActiveChannelAuthorization.collision',
      title: 'rejects a token belonging to another channel',
      condition: 'The active grant receives the same token already registered to another channel.',
      expectedResult:
        'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211) and leaves the entire record unchanged.',
    },
    storeFailure: {
      id: 'integration.refreshActiveChannelAuthorization.storeFailure',
      title: 'preserves the original store failure',
      condition: 'A store operation reports a failure.',
      expectedResult:
        'Returns the same failure and leaves the record unchanged. Only a failed write follows an HTTP request.',
      patterns: {
        lock: {
          label: 'lock acquisition',
          condition: 'Acquiring the lock fails.',
        },
        read: {
          label: 'locked record',
          condition: 'Reading the record fails.',
        },
        write: {
          label: 'replacement write',
          condition: 'The store cannot save the rotated token.',
        },
      },
    },
    rejectedToken: {
      id: 'integration.refreshActiveChannelAuthorization.rejectedToken',
      title: 'preserves the rejection of the stored token',
      condition: 'Google returns HTTP 400 and invalid_grant during refresh.',
      expectedResult: 'Returns AUTH_STORED_TOKEN_REJECTED (3202) without a record write.',
    },
    scopeLookupFailed: {
      id: 'integration.refreshActiveChannelAuthorization.scopeLookupFailed',
      title: 'retains the saved replacement when scope lookup fails',
      condition:
        'The refresh response omits the scope, and checking the access token returns HTTP 503.',
      expectedResult:
        'The new refresh token is already saved when the scope check starts. Returns AUTH_TOKEN_REFRESH_FAILED (3224).',
    },
    refreshFirst: {
      id: 'integration.refreshActiveChannelAuthorization.refreshFirst',
      title: 'serializes pending operations behind token rotation',
      condition:
        'A refresh holds the lock while waiting for Google. A second operation joins the queue.',
      expectedResult:
        'The refresh returns readOnly access. Only the first request reaches Google and the next operation reads the committed token.',
      patterns: {
        refresh: {
          label: 'another refresh',
          condition: 'A second refresh uses the original snapshot.',
          expectedResult:
            'The second refresh returns AUTH_REGISTRATION_CHANGED (3210) and leaves the replacement in place.',
        },
        select: {
          label: 'selection',
          condition: 'The second operation selects another channel.',
          expectedResult: 'The new selection and the rotated token are both preserved.',
        },
        revoke: {
          label: 'revocation',
          condition: 'The second operation begins revocation.',
          expectedResult:
            'Revocation stores the rotated token and the other registration token as pending.',
        },
      },
    },
    refreshLast: {
      id: 'integration.refreshActiveChannelAuthorization.refreshLast',
      title: 'rechecks an authorization after a pending change',
      condition: 'A channel selection or revocation acquires the lock before the pending refresh.',
      expectedResult:
        'The first operation commits and the refresh reports the new state without reaching Google or overwriting it.',
      patterns: {
        select: {
          label: 'selection',
          condition: 'Another channel becomes active.',
          expectedResult: 'The refresh returns AUTH_REGISTRATION_CHANGED (3210).',
        },
        revoke: {
          label: 'revocation',
          condition: 'Revocation disables all registrations.',
          expectedResult: 'The refresh returns AUTH_REVOCATION_IN_PROGRESS (3209).',
        },
      },
    },
    abort: {
      id: 'integration.refreshActiveChannelAuthorization.abort',
      title: 'propagates the exact cancellation reason at store boundaries',
      condition: 'An interruption occurs before, inside or immediately after the locked operation.',
      expectedResult:
        'Rejects with the caller reason. Only a completed refresh reaches Google and saves its replacement.',
      patterns: {
        beforeLock: {
          label: 'before lock',
          condition: 'The caller already cancelled.',
        },
        afterWait: {
          label: 'after waiting',
          condition: 'The signal is aborted before the lock callback starts.',
        },
        duringRead: {
          label: 'while reading',
          condition: 'Reading the active record completes after cancellation.',
        },
        afterRelease: {
          label: 'at lock release',
          condition: 'The result returns from the lock after cancellation.',
        },
      },
    },
  },
} as const satisfies CaseSuite
