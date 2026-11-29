import type { CaseSuite } from '#test/cases/types'

/** Verify the channel, preserve its rotated token and check write access on reauthorization. */
export const resolveLoginRefreshTokenSuite = {
  testFile: 'test/integration/auth/login/resolveLoginRefreshToken.test.ts',
  cases: {
    early: {
      id: 'integration.resolveLoginRefreshToken.early',
      title: 'resolves the login before making a refresh request',
      condition:
        'The code exchange is complete and the login attempts to select a token for the target ID.',
      expectedResult: 'Completes without acquiring the lock or sending an HTTP request.',
      patterns: {
        issued: {
          label: 'issued token',
          condition: 'The code exchange supplied a refresh token.',
          expectedResult: 'Returns the initial store snapshot and the issued value.',
        },
        missingStore: {
          label: 'missing store',
          condition: 'No token was issued and no store record exists.',
          expectedResult:
            'Returns AUTH_REFRESH_TOKEN_REQUIRED (3228) with empty params and no cause.',
        },
        unregistered: {
          label: 'unregistered channel',
          condition: 'No token was issued and the store has no registration for the target ID.',
          expectedResult:
            'Returns AUTH_REFRESH_TOKEN_REQUIRED (3228) with empty params and no cause.',
        },
        revoking: {
          label: 'revocation in progress',
          condition: 'The saved state is revoking.',
          expectedResult:
            'Returns AUTH_REVOCATION_IN_PROGRESS (3209) with empty params and no cause.',
        },
        aborted: {
          label: 'already aborted',
          condition: 'The caller aborted before requesting a token.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
        },
      },
    },
    lockedRegistration: {
      id: 'integration.resolveLoginRefreshToken.lockedRegistration',
      title: 'rejects a changed registration before sending a refresh',
      condition:
        'A stored refresh token was found at login start but the locked record has changed.',
      expectedResult:
        'Returns 3210 before any Google request or write and preserves the current state.',
      patterns: {
        missing: { label: 'missing record', condition: 'The registration was removed.' },
        revoking: {
          label: 'revoking record',
          condition: 'Revocation began.',
          expectedResult: 'Returns 3209 without refreshing or writing.',
        },
        client: { label: 'changed client configuration', condition: 'The client secret changed.' },
        target: {
          label: 'changed target registration',
          condition: 'Another request replaced the target token.',
        },
        other: {
          label: 'changed other registration',
          condition: 'Another registered channel has a new token.',
        },
      },
    },
    storeFailure: {
      id: 'integration.resolveLoginRefreshToken.storeFailure',
      title: 'propagates the store failure without committing a token replacement',
      condition: 'A store operation fails while verifying a token for the existing channel.',
      expectedResult: 'The original failure is returned and the stored record is unchanged.',
      patterns: {
        lock: { label: 'lock failed', condition: 'The lock cannot be acquired before the read.' },
        read: { label: 'read failed', condition: 'The locked reader fails before refresh.' },
        write: {
          label: 'write failed',
          condition: 'The writer fails after verifying a read-only replacement and its channel ID.',
        },
      },
    },
    verified: {
      id: 'integration.resolveLoginRefreshToken.verified',
      title: 'verifies a stored token against the target channel',
      condition:
        'The code exchange omitted its refresh token. The target channel has a stored registration.',
      expectedResult:
        'Uses the target registration to refresh access, confirms write access and checks the returned channel ID.',
      patterns: {
        existing: {
          label: 'existing value',
          condition:
            'The refresh response includes the requested scope and omits a replacement token.',
          expectedResult:
            'Returns the locked snapshot and stored value as verified-existing without rewriting the record.',
        },
        unchanged: {
          label: 'same token issued',
          condition: 'Google explicitly returns the stored refresh token value.',
          expectedResult: 'Returns the verified token and locked snapshot without writing.',
        },
        rotated: {
          label: 'rotated value',
          condition:
            'The refresh response supplies a replacement token for the verified registration.',
          expectedResult:
            'Saves only the target token, keeps the selected channel, and returns the updated snapshot and replacement as verified-existing.',
        },
        omittedScope: {
          label: 'scope omitted',
          condition:
            'The refresh response omits scope and the access token information grants the requested scope.',
          expectedResult: 'Checks the token information before requesting the channel.',
        },
      },
    },
    readOnly: {
      id: 'integration.resolveLoginRefreshToken.readOnly',
      title: 'rejects read-only access after verifying the channel and preserving a replacement',
      condition:
        'Refreshing the stored token grants only YouTube read access for the target channel.',
      expectedResult:
        'Requests the channel identity and returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233).',
      patterns: {
        existing: {
          label: 'existing token',
          condition: 'The refresh response includes the read scope and omits the replacement.',
          expectedResult: 'Reports 3233 after verifying the channel without writing to the store.',
        },
        rotated: {
          label: 'rotated token',
          condition: 'The refresh response includes the read scope and a new refresh token.',
          expectedResult:
            'Saves only the target token after confirming the channel ID, then reports 3233.',
        },
        omittedScope: {
          label: 'scope lookup after rotation',
          condition:
            'The refresh response omits the scope and issues a replacement. Token information confirms read-only access.',
          expectedResult:
            'Looks up the scope, checks the channel, saves the target token and returns 3233.',
        },
      },
    },
    cancelledReadOnlyRotation: {
      id: 'integration.resolveLoginRefreshToken.cancelledReadOnlyRotation',
      title: 'returns cancellation after saving a verified read-only replacement',
      condition:
        'The caller cancels during channel lookup after the refresh returns a read-only token and a replacement.',
      expectedResult:
        'Completes channel verification, saves the replacement and returns AUTH_LOGIN_ABORTED (3208).',
    },
    invalidResponse: {
      id: 'integration.resolveLoginRefreshToken.invalidResponse',
      title: 'rejects a token that cannot be verified',
      condition:
        'A registered channel has a stored token, but the refresh or channel information fails validation.',
      expectedResult:
        'Stops verification without writing to the store and returns the applicable failure.',
      patterns: {
        token: {
          label: 'invalid token response',
          condition: 'The refresh response does not provide usable bearer credentials.',
          expectedResult:
            'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) with empty params and no cause.',
        },
        expired: {
          label: 'expired access token',
          condition: 'The refresh response grants the requested scope but reports a past expiry.',
          expectedResult:
            'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) before requesting the channel.',
        },
        scope: {
          label: 'insufficient refresh scope',
          condition: 'The refresh response contains no supported YouTube scope.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
        },
        infoScope: {
          label: 'insufficient token information scope',
          condition:
            'The refresh response omits scope and the token information confirms no supported YouTube scope.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
        },
        otherChannel: {
          label: 'different channel ID',
          condition:
            'The read-only access token identifies a different channel while a replacement is pending.',
          expectedResult:
            'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211) with empty params and no cause.',
        },
        collision: {
          label: 'token already registered',
          condition:
            'The read-only access token identifies the target channel but the replacement belongs to another registration.',
          expectedResult: 'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211) without writing.',
        },
        ambiguousChannel: {
          label: 'unconfirmed channel',
          condition: 'The channel response does not identify exactly one channel.',
          expectedResult: 'Returns AUTH_CHANNEL_UNCONFIRMED (3205) with empty params and no cause.',
        },
      },
    },
    transport: {
      id: 'integration.resolveLoginRefreshToken.transport',
      title: 'classifies failures while verifying a stored token',
      condition: 'An endpoint rejects a request made during verification.',
      expectedResult: 'Stops at the failing endpoint and returns the applicable error.',
      patterns: {
        rejected: {
          label: 'invalid grant',
          condition:
            'The refresh endpoint rejects the stored token with HTTP 400 and invalid_grant.',
          expectedResult:
            'Returns AUTH_STORED_TOKEN_REJECTED (3202) with empty params and no cause.',
        },
        unavailable: {
          label: 'unavailable refresh endpoint',
          condition: 'The refresh endpoint returns HTTP 503 with invalid_grant.',
          expectedResult:
            'Returns AUTH_TOKEN_REFRESH_FAILED (3224) with empty params and no cause.',
        },
        infoFailed: {
          label: 'token information unavailable',
          condition:
            'The refresh succeeds without a scope and the token information request returns HTTP 400 with invalid_grant.',
          expectedResult:
            'Returns AUTH_TOKEN_REFRESH_FAILED (3224) with empty params and no cause.',
        },
        channelDenied: {
          label: 'channel request denied',
          condition: 'The channel lookup is denied after the token is refreshed.',
          expectedResult:
            'Returns AUTH_CHANNEL_ACCESS_DENIED (3229) with httpStatus 403 and no cause.',
        },
      },
    },
    abortBeforeRefresh: {
      id: 'integration.resolveLoginRefreshToken.abortBeforeRefresh',
      title: 'honors cancellation while acquiring or reading the store',
      condition: 'The caller cancels before the locked registration can be used.',
      expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) and skips refresh and persistence.',
      patterns: {
        lock: {
          label: 'waiting for lock',
          condition: 'The caller aborts just before acquiring the lock.',
        },
        read: {
          label: 'during the read',
          condition: 'The caller aborts while the locked reader is running.',
        },
      },
    },
    stopped: {
      id: 'integration.resolveLoginRefreshToken.stopped',
      title: 'stops verification on interruption or deadline',
      condition:
        'An HTTP request with no replacement token is in progress when the caller cancels login or the request reaches its deadline.',
      expectedResult: 'Returns the applicable failure and sends no further requests.',
      patterns: {
        refreshAbort: {
          label: 'interrupted refresh',
          condition: 'The caller aborts during the token refresh.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
        },
        infoAbort: {
          label: 'interrupted token information request',
          condition: 'The caller aborts during the scope lookup.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
        },
        channelAbort: {
          label: 'interrupted channel lookup',
          condition: 'The caller aborts during the channel lookup.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
        },
        refreshTimeout: {
          label: 'refresh deadline',
          condition: 'The refresh request reaches its deadline.',
          expectedResult: 'Returns AUTH_TOKEN_TIMEOUT (3225) with empty params and no cause.',
        },
        infoTimeout: {
          label: 'token information deadline',
          condition: 'The scope lookup reaches its deadline.',
          expectedResult: 'Returns AUTH_TOKEN_TIMEOUT (3225) with empty params and no cause.',
        },
        channelTimeout: {
          label: 'channel deadline',
          condition: 'The channel lookup reaches its deadline.',
          expectedResult: 'Returns YOUTUBE_TIMEOUT (3001) with timeoutMs 10000 and no cause.',
        },
      },
    },
  },
} as const satisfies CaseSuite
