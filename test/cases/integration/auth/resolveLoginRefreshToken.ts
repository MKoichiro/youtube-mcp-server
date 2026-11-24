import type { CaseSuite } from '#test/cases/types'

/** 保管済みの更新トークンを使い，読み取り権限と登録先チャンネルを再確認する条件． */
export const resolveLoginRefreshTokenSuite = {
  testFile: 'test/integration/auth/resolveLoginRefreshToken.test.ts',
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
          expectedResult: 'Returns refresh-token-required.',
        },
        unregistered: {
          label: 'unregistered channel',
          condition: 'No token was issued and the store has no registration for the target ID.',
          expectedResult: 'Returns refresh-token-required.',
        },
        revoking: {
          label: 'revocation in progress',
          condition: 'The saved state is revoking.',
          expectedResult: 'Returns revocation-in-progress.',
        },
        aborted: {
          label: 'already aborted',
          condition: 'The caller aborted before requesting a token.',
          expectedResult: 'Returns login-aborted.',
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
          expectedResult: 'Returns invalid-token-response.',
        },
        scope: {
          label: 'insufficient refresh scope',
          condition: 'The scope in the refresh response omits the YouTube read permission.',
          expectedResult: 'Returns login-scope-not-granted.',
        },
        infoScope: {
          label: 'insufficient token information scope',
          condition:
            'The refresh response omits scope and the token information does not grant the YouTube read permission.',
          expectedResult: 'Returns login-scope-not-granted.',
        },
        otherChannel: {
          label: 'different channel ID',
          condition: 'The refreshed access token identifies a different channel.',
          expectedResult: 'Returns channel-token-mismatch.',
        },
        ambiguousChannel: {
          label: 'unconfirmed channel',
          condition: 'The channel response does not identify exactly one channel.',
          expectedResult: 'Returns login-channel-unconfirmed.',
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
          expectedResult: 'Returns stored-token-rejected.',
        },
        unavailable: {
          label: 'unavailable refresh endpoint',
          condition: 'The refresh endpoint is temporarily unavailable.',
          expectedResult: 'Returns token-refresh-failed.',
        },
        infoFailed: {
          label: 'token information unavailable',
          condition:
            'The refresh succeeds without a scope but the token information request fails.',
          expectedResult: 'Returns token-refresh-failed.',
        },
        channelDenied: {
          label: 'channel request denied',
          condition: 'The channel lookup is denied after the token is refreshed.',
          expectedResult: 'Returns channel-access-denied.',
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
          expectedResult: 'Returns login-aborted.',
        },
        infoAbort: {
          label: 'interrupted token information request',
          condition: 'The caller aborts during the scope lookup.',
          expectedResult: 'Returns login-aborted.',
        },
        channelAbort: {
          label: 'interrupted channel lookup',
          condition: 'The caller aborts during the channel lookup.',
          expectedResult: 'Returns login-aborted.',
        },
        refreshTimeout: {
          label: 'refresh deadline',
          condition: 'The refresh request reaches its deadline.',
          expectedResult: 'Returns login-timeout.',
        },
        infoTimeout: {
          label: 'token information deadline',
          condition: 'The scope lookup reaches its deadline.',
          expectedResult: 'Returns login-timeout.',
        },
        channelTimeout: {
          label: 'channel deadline',
          condition: 'The channel lookup reaches its deadline.',
          expectedResult: 'Returns login-timeout.',
        },
      },
    },
  },
} as const satisfies CaseSuite
