import type { CaseSuite } from '#test/cases/types'

/** Map Google refresh and permission responses to an access token or a failure safe to disclose. */
export const refreshGoogleAccessTokenSuite = {
  testFile: 'test/integration/auth/tokenRefresh/refreshGoogleAccessToken.test.ts',
  cases: {
    rotation: {
      id: 'integration.refreshGoogleAccessToken.rotation',
      title: 'returns the rotated token and its access token expiry',
      condition:
        'The refresh endpoint issues a new refresh token, an access token valid for 600 seconds and the requested scope.',
      expectedResult:
        'Posts the saved credential and client settings once, rejects redirects and returns the replacement and absolute expiry in milliseconds without logging the response.',
    },
    noRotation: {
      id: 'integration.refreshGoogleAccessToken.noRotation',
      title: 'returns a new access token with no replacement or known expiry',
      condition: 'The refresh response has no refresh token or expiry.',
      expectedResult: 'Returns null for both omitted fields and makes only the required requests.',
      patterns: {
        explicit: {
          label: 'explicit scope',
          condition: 'The refresh response confirms YouTube read access.',
        },
        omitted: {
          label: 'omitted scope',
          condition: 'The token information confirms YouTube read access.',
          expectedResult:
            'Uses the new bearer token to check its scope, rejects redirects and leaves both omitted fields null.',
        },
      },
    },
    skipSave: {
      id: 'integration.refreshGoogleAccessToken.skipSave',
      title: 'skips storage when Google supplies no replacement',
      condition: 'The response grants the requested scope.',
      expectedResult:
        'Returns the access token after one request without calling the save operation.',
      patterns: {
        omitted: { label: 'omitted refresh token', condition: 'Google omits the refresh token.' },
        unchanged: {
          label: 'unchanged refresh token',
          condition: 'Google returns the stored value.',
        },
      },
    },
    rejectedBeforeSave: {
      id: 'integration.refreshGoogleAccessToken.rejectedBeforeSave',
      title: 'validates the token response before saving a replacement',
      condition: 'Google supplies a replacement in an unusable response.',
      expectedResult:
        'Returns the corresponding failure without saving or requesting token information.',
      patterns: {
        malformed: { label: 'malformed access token', condition: 'The access token is empty.' },
        denied: {
          label: 'missing required scope',
          condition: 'The response explicitly grants only email access.',
        },
      },
    },
    savedToken: {
      id: 'integration.refreshGoogleAccessToken.savedToken',
      title: 'returns the access token after storage and scope verification',
      condition:
        'The replacement is saved and the token information request confirms YouTube read access.',
      expectedResult:
        'Saves the replacement once and returns both issued tokens with no known expiry.',
    },
    saveBeforeLookup: {
      id: 'integration.refreshGoogleAccessToken.saveBeforeLookup',
      title: 'finishes saving a replacement before looking up the scope',
      condition:
        'Saving takes an event loop turn and the following scope request returns HTTP 503.',
      expectedResult:
        'Saves the new refresh token once, then looks up the scope and returns AUTH_TOKEN_REFRESH_FAILED (3224).',
    },
    saveBeforeExpiryCheck: {
      id: 'integration.refreshGoogleAccessToken.saveBeforeExpiryCheck',
      title: 'saves the replacement even when the access token has expired',
      condition:
        'The response supplies a new refresh token, the requested scope and an expired access token.',
      expectedResult:
        'Saves the replacement once and returns AUTH_TOKEN_RESPONSE_INVALID (3226) without looking up the scope.',
    },
    saveFailure: {
      id: 'integration.refreshGoogleAccessToken.saveFailure',
      title: 'propagates a store failure before checking the scope',
      condition: 'The save operation returns a locked store failure for the new refresh token.',
      expectedResult: 'Returns the exact failure and skips the scope request.',
    },
    saveThrows: {
      id: 'integration.refreshGoogleAccessToken.saveThrows',
      title: 'maps an unexpected storage rejection to an unavailable store',
      condition: 'The save operation rejects with a private diagnostic.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without the diagnostic and skips the scope request.',
    },
    abortDuringRotation: {
      id: 'integration.refreshGoogleAccessToken.abortDuringRotation',
      title: 'finishes saving an in-flight replacement before reporting cancellation',
      condition:
        'The caller cancels during the refresh request and Google issues a replacement with no scope.',
      expectedResult:
        'Waits for the save, rejects with the same reason, and sends no scope request.',
    },
    abortLookupAfterSave: {
      id: 'integration.refreshGoogleAccessToken.abortLookupAfterSave',
      title: 'forwards caller cancellation to the scope lookup after storage',
      condition: 'The token information request is in flight after the replacement has been saved.',
      expectedResult: 'Aborts the HTTP request and rejects with the same reason.',
    },
    rotationDeadline: {
      id: 'integration.refreshGoogleAccessToken.rotationDeadline',
      title: 'keeps the HTTP deadline while awaiting a possible replacement',
      condition:
        'The token endpoint does not respond before the request deadline and a save operation was supplied.',
      expectedResult:
        'Stops the request after ten seconds, returns AUTH_TOKEN_TIMEOUT (3225) and skips storage.',
    },
    invalidResponse: {
      id: 'integration.refreshGoogleAccessToken.invalidResponse',
      title: 'rejects an unusable token response',
      condition: 'The token endpoint returns HTTP 200 with invalid data.',
      expectedResult:
        'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) with empty params and no cause after a single request.',
      patterns: {
        emptyAccess: {
          label: 'empty access token',
          condition: 'The access token is an empty string.',
        },
        zeroLifetime: {
          label: 'zero lifetime',
          condition: 'The access token has zero seconds left.',
        },
        pastExpiry: { label: 'past expiry', condition: 'The SDK returns an expiry in the past.' },
        invalidLifetime: {
          label: 'invalid lifetime',
          condition: 'The expiry cannot be converted into a number.',
        },
        nullBody: { label: 'null body', condition: 'The response body is JSON null.' },
        primitiveBody: {
          label: 'primitive body',
          condition: 'The response body is a JSON string.',
        },
      },
    },
    deniedScope: {
      id: 'integration.refreshGoogleAccessToken.deniedScope',
      title: 'requires the YouTube read scope',
      condition: 'Google confirms only an unrelated scope.',
      expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
      patterns: {
        refreshResponse: {
          label: 'refresh response',
          condition: 'The refresh response includes the unrelated scope.',
        },
        tokenInfo: {
          label: 'token information',
          condition: 'Only the token information response reports the granted scope.',
        },
      },
    },
    httpFailure: {
      id: 'integration.refreshGoogleAccessToken.httpFailure',
      title: 'classifies an HTTP error using its stage, status and reason',
      condition: 'Google returns an HTTP error with a private diagnostic.',
      expectedResult:
        'Returns AUTH_TOKEN_REFRESH_FAILED (3224) with empty params, no cause and no private diagnostic.',
      patterns: {
        rejected: {
          label: 'rejected credential',
          condition: 'The refresh endpoint returns HTTP 400 with invalid_grant.',
          expectedResult:
            'Returns AUTH_STORED_TOKEN_REJECTED (3202) with empty params, no cause and no private diagnostic.',
        },
        otherReason: {
          label: 'other rejection',
          condition: 'The refresh endpoint returns HTTP 400 with invalid_client.',
        },
        unavailable: {
          label: 'unavailable endpoint',
          condition: 'The refresh endpoint returns HTTP 503 with invalid_grant.',
        },
        infoRejected: {
          label: 'scope lookup rejected',
          condition:
            'The token information endpoint returns HTTP 400 with invalid_grant after a successful refresh.',
        },
      },
    },
    alreadyAborted: {
      id: 'integration.refreshGoogleAccessToken.alreadyAborted',
      title: 'preserves an existing cancellation',
      condition: 'The caller cancels before the token request.',
      expectedResult: 'Rejects with the original reason and sends no request.',
    },
    aborted: {
      id: 'integration.refreshGoogleAccessToken.aborted',
      title: 'preserves caller cancellation during a request',
      condition: 'The caller aborts an in-flight Google request.',
      expectedResult: 'Rejects with the original reason and stops sending requests.',
      patterns: {
        refreshRequest: {
          label: 'during refresh',
          condition: 'The token endpoint is handling the request.',
        },
        tokenInfo: {
          label: 'during scope lookup',
          condition: 'The token information request is in progress.',
        },
      },
    },
    timeout: {
      id: 'integration.refreshGoogleAccessToken.timeout',
      title: 'reports a token request deadline',
      condition: 'The Google request reaches the configured deadline.',
      expectedResult:
        'Uses a ten-second timeout and returns AUTH_TOKEN_TIMEOUT (3225) with empty params and no cause.',
      patterns: {
        refreshRequest: {
          label: 'refresh timeout',
          condition: 'The refresh request reaches its deadline.',
        },
        tokenInfo: {
          label: 'scope lookup timeout',
          condition: 'The token information request reaches its deadline.',
        },
      },
    },
  },
} as const satisfies CaseSuite
