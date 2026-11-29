import type { CaseSuite } from '#test/cases/types'

/** Cover terminal consent instructions, loopback callbacks, registration and cancellation. */
export const runChannelLoginSuite = {
  testFile: 'test/integration/auth/login/runChannelLogin.test.ts',
  cases: {
    register: {
      id: 'integration.runChannelLogin.register',
      title: 'uses the original consent request to register the confirmed channel',
      condition:
        'The browser returns a code with the state from the displayed URL. The exchange returns tokens and omits scope.',
      expectedResult:
        'Requests only youtube.force-ssl, exchanges the code with the original redirect URI and matching PKCE verifier, confirms write access through token information, then looks up the channel before saving.',
      patterns: {
        first: {
          label: 'first registration',
          condition: 'The store is empty and a desktop client file is supplied.',
          expectedResult:
            'Registers and selects the first channel using the supplied configuration.',
        },
        additional: {
          label: 'additional registration',
          condition: 'The store holds a client configuration and an active channel.',
          expectedResult: 'Adds the confirmed channel and retains the active selection.',
        },
        ambiguous: {
          label: 'ambiguous channel',
          condition: 'The channel lookup returns two channel IDs after a successful code exchange.',
          expectedResult:
            'Returns AUTH_CHANNEL_UNCONFIRMED (3205) without locking or writing the store.',
        },
        unavailable: {
          label: 'write unavailable',
          condition: 'The locked read succeeds and the store reports unavailable on write.',
          expectedResult:
            'Returns the original AUTH_STORE_UNAVAILABLE (3204) write failure and preserves the latest registrations and selection.',
        },
        changed: {
          label: 'registration changed during consent',
          condition:
            'The saved registrations change between the initial read and the locked update.',
          expectedResult:
            'Returns AUTH_REGISTRATION_CHANGED (3210) and preserves the latest record.',
        },
      },
    },
    quotaPropagation: {
      id: 'integration.runChannelLogin.quotaPropagation',
      title: 'returns the same failure result from the channel lookup',
      condition: 'The YouTube API request reports an exhausted quota after code exchange.',
      expectedResult:
        'Returns the original quota failure by reference without locking or writing the store.',
    },
    clientFilePropagation: {
      id: 'integration.runChannelLogin.clientFilePropagation',
      title: 'returns the same failure result from the desktop client file reader',
      condition: 'The first login reads a client file containing malformed JSON.',
      expectedResult:
        'Returns the original AUTH_CLIENT_FILE_INVALID (3215) result with reason invalid-client-json before listening, displaying a URL, contacting Google or saving.',
    },
    invalidRecord: {
      id: 'integration.runChannelLogin.invalidRecord',
      title: 'stops login when the stored registration cannot be decoded',
      condition: 'The initial read returns a stored record that cannot be used.',
      expectedResult:
        'Returns AUTH_STORE_RECORD_INVALID (3207) before opening the listener, displaying a URL, contacting Google or saving.',
      patterns: {
        syntax: {
          label: 'malformed JSON',
          condition: 'The stored text is incomplete JSON.',
          expectedResult: 'Reports only the invalid-json reason and no cause.',
        },
        state: {
          label: 'invalid state',
          condition: 'The stored JSON is an empty object.',
          expectedResult: 'Reports only the invalid-state reason and no cause.',
        },
      },
    },
    preparationFailure: {
      id: 'integration.runChannelLogin.preparationFailure',
      title: 'propagates the original consent URL preparation failure',
      condition: 'The SDK rejects verifier generation after the callback listener starts.',
      expectedResult:
        'Returns the original AUTH_LOGIN_REQUEST_FAILED (3216) result, releases the listener and skips URL display, token exchange and saving.',
    },
    preflight: {
      id: 'integration.runChannelLogin.preflight',
      title: 'stops before displaying a consent URL',
      condition: 'The initial login checks cannot proceed.',
      expectedResult:
        'Returns the classified AppError without displaying a URL, contacting Google or saving.',
      patterns: {
        aborted: { label: 'already aborted', condition: 'The caller has already aborted.' },
        locked: {
          label: 'locked store',
          condition: 'The initial store read reports a lock.',
          expectedResult:
            'Returns the original AUTH_STORE_LOCKED (3203) read failure before listening.',
        },
        missingFile: {
          label: 'missing client file',
          condition: 'The first login supplies no client file.',
        },
        unexpectedFile: {
          label: 'unexpected client file',
          condition: 'A login with a saved client configuration also supplies a client file.',
        },
      },
    },
    stop: {
      id: 'integration.runChannelLogin.stop',
      title: 'releases the callback port before returning a login failure',
      condition: 'A login has opened its callback listener but cannot complete consent.',
      expectedResult:
        'Returns the failure, closes the listener and keeps the existing registration without a token exchange or store write.',
      patterns: {
        denied: {
          label: 'consent denied',
          condition: 'The browser returns access_denied with the expected state.',
          expectedResult:
            'Replies with HTTP 200, returns the original AUTH_CONSENT_DENIED (3220) parser result and releases the listener without an exchange or save.',
        },
        mismatch: {
          label: 'state mismatch',
          condition: 'The callback supplies a different state.',
          expectedResult:
            'Replies with HTTP 400, returns the original AUTH_CALLBACK_INVALID (3219) parser result with reason state-mismatch and releases the listener without an exchange or save.',
        },
        aborted: {
          label: 'aborted during consent',
          condition: 'The caller aborts while the listener is open.',
        },
        displayFailed: {
          label: 'display failed',
          condition: 'The terminal callback throws while displaying the URL.',
        },
      },
    },
    earlyCallback: {
      id: 'integration.runChannelLogin.earlyCallback',
      title: 'rejects a valid callback received before the consent URL is ready',
      condition: 'A code with the expected state arrives while PKCE preparation is pending.',
      expectedResult:
        'Returns AUTH_CALLBACK_INVALID (3219) with reason early-callback, releases the listener and skips URL display, token exchange and saving.',
    },
    earlyDenial: {
      id: 'integration.runChannelLogin.earlyDenial',
      title: 'propagates a consent denial received before the consent URL is ready',
      condition:
        'Google returns access_denied with the expected state while PKCE preparation is pending.',
      expectedResult:
        'Replies with HTTP 200, returns the original AUTH_CONSENT_DENIED (3220) parser result, releases the listener and skips URL display, token exchange and saving.',
    },
    deadlineDuringPreparation: {
      id: 'integration.runChannelLogin.deadlineDuringPreparation',
      title: 'finishes a timed-out login while PKCE preparation is pending',
      condition: 'The callback deadline expires before the consent URL is ready.',
      expectedResult:
        'Returns AUTH_CALLBACK_TIMEOUT (3222), releases the listener and skips URL display.',
    },
    concurrent: {
      id: 'integration.runChannelLogin.concurrent',
      title: 'keeps concurrent login attempts separate',
      condition: 'Two logins are waiting for consent at the same time.',
      expectedResult: 'Displays distinct state values and loopback ports for the two attempts.',
    },
  },
} as const satisfies CaseSuite
