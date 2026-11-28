import type { CaseSuite } from '#test/cases/types'

/** Recheck read access and the registered channel using the stored refresh token. */
export const resolveLoginRefreshTokenSuite = {
  testFile: 'test/integration/auth/login/resolveLoginRefreshToken.test.ts',
  cases: {
    early: {
      id: 'integration.resolveLoginRefreshToken.early',
      title: 'resolves the login before making a refresh request',
      condition:
        'The code exchange is complete and the login attempts to select a token for the target ID.',
      expectedResult: 'Completes without sending an HTTP request.',
      patterns: {
        issued: {
          label: 'issued token',
          condition: 'The code exchange supplied a refresh token.',
          expectedResult: 'Returns the issued value.',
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
    verified: {
      id: 'integration.resolveLoginRefreshToken.verified',
      title: 'verifies a stored token against the target channel',
      condition:
        'The code exchange omitted its refresh token. The target channel has a stored registration.',
      expectedResult:
        'Uses the target registration to refresh access, confirms the read scope and checks the returned channel ID.',
      patterns: {
        existing: {
          label: 'existing value',
          condition:
            'The refresh response includes the requested scope and omits a replacement token.',
          expectedResult: 'Returns the stored value as verified-existing.',
        },
        rotated: {
          label: 'rotated value',
          condition:
            'The refresh response supplies a replacement token for the verified registration.',
          expectedResult: 'Returns the replacement value as issued.',
        },
        omittedScope: {
          label: 'scope omitted',
          condition:
            'The refresh response omits scope and the access token information grants the requested scope.',
          expectedResult: 'Checks the token information before requesting the channel.',
        },
      },
    },
    invalidResponse: {
      id: 'integration.resolveLoginRefreshToken.invalidResponse',
      title: 'rejects a token that cannot be verified',
      condition:
        'A registered channel has a stored token, but the refresh or channel information fails validation.',
      expectedResult: 'Stops verification and returns only the applicable failure.',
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
          condition: 'The scope in the refresh response omits the YouTube read permission.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
        },
        infoScope: {
          label: 'insufficient token information scope',
          condition:
            'The refresh response omits scope and the token information does not grant the YouTube read permission.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
        },
        otherChannel: {
          label: 'different channel ID',
          condition: 'The refreshed access token identifies a different channel.',
          expectedResult:
            'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211) with empty params and no cause.',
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
    stopped: {
      id: 'integration.resolveLoginRefreshToken.stopped',
      title: 'stops verification on interruption or deadline',
      condition: 'An HTTP request is in progress when its signal is aborted.',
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
