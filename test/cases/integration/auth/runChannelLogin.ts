import type { CaseSuite } from '#test/cases/types'

/** 端末への同意 URL の表示，ループバック待受から登録までの流れと，中断時の終了条件． */
export const runChannelLoginSuite = {
  testFile: 'test/integration/auth/runChannelLogin.test.ts',
  cases: {
    register: {
      id: 'integration.runChannelLogin.register',
      title: 'uses the original consent request to register the confirmed channel',
      condition: 'The browser returns a code with the state from the displayed URL.',
      expectedResult:
        'Exchanges the code using the same redirect URI and matching PKCE verifier, then looks up the channel before saving.',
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
          expectedResult: 'Returns login-channel-unconfirmed without locking or writing the store.',
        },
        unavailable: {
          label: 'write unavailable',
          condition: 'The locked read succeeds and the store reports unavailable on write.',
          expectedResult:
            'Returns unavailable and preserves the latest registrations and selection.',
        },
        changed: {
          label: 'registration changed during consent',
          condition:
            'The saved registrations change between the initial read and the locked update.',
          expectedResult: 'Returns registration-changed and preserves the latest record.',
        },
      },
    },
    preflight: {
      id: 'integration.runChannelLogin.preflight',
      title: 'stops before displaying a consent URL',
      condition: 'The initial login checks cannot proceed.',
      expectedResult: 'Returns the reason without displaying a URL, contacting Google or saving.',
      patterns: {
        aborted: { label: 'already aborted', condition: 'The caller has already aborted.' },
        locked: { label: 'locked store', condition: 'The initial store read reports a lock.' },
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
        'Returns the failure, closes the listener and skips token exchange and saving.',
      patterns: {
        denied: {
          label: 'consent denied',
          condition: 'The browser returns access_denied with the expected state.',
        },
        mismatch: {
          label: 'state mismatch',
          condition: 'The callback supplies a different state.',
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
    deadlineDuringPreparation: {
      id: 'integration.runChannelLogin.deadlineDuringPreparation',
      title: 'finishes a timed-out login while PKCE preparation is pending',
      condition: 'The callback deadline expires before the consent URL is ready.',
      expectedResult: 'Returns login-timeout, releases the listener and skips URL display.',
    },
    concurrent: {
      id: 'integration.runChannelLogin.concurrent',
      title: 'keeps concurrent login attempts separate',
      condition: 'Two logins are waiting for consent at the same time.',
      expectedResult: 'Displays distinct state values and loopback ports for the two attempts.',
    },
  },
} as const satisfies CaseSuite
