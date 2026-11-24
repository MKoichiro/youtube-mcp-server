import type { CaseSuite } from '#test/cases/types'

/** Google の同意 URL と，端末に保持する PKCE 検証値の生成条件． */
export const createGoogleLoginRequestSuite = {
  testFile: 'test/unit/auth/createGoogleLoginRequest.test.ts',
  cases: {
    consent: {
      id: 'unit.createGoogleLoginRequest.consent',
      title: 'prepares a Google consent URL for offline YouTube read access',
      condition: 'A desktop client, a loopback redirect URI and a state are provided.',
      expectedResult:
        'The Google URL requests an authorization code for the expected client, redirect URI, scope and state with offline access, account selection and consent. The returned client uses the same ID and redirect URI.',
    },
    proof: {
      id: 'unit.createGoogleLoginRequest.proof',
      title: 'uses the S256 challenge without disclosing the verifier or client secret',
      condition: 'The SDK generates a verifier and a consent URL.',
      expectedResult:
        'The challenge equals the base64url encoded SHA-256 digest of the returned verifier. Neither secret appears in the URL.',
    },
    independent: {
      id: 'unit.createGoogleLoginRequest.independent',
      title: 'keeps concurrent login attempts independent',
      condition: 'Two logins use the same configuration and different states.',
      expectedResult:
        'Each request gets its own client, verifier and challenge and retains its own state.',
    },
    emptyState: {
      id: 'unit.createGoogleLoginRequest.emptyState',
      title: 'rejects an empty state before generating a verifier',
      condition: 'The state is an empty string.',
      expectedResult: 'Returns only login-request-failed without requesting a verifier.',
    },
    missingChallenge: {
      id: 'unit.createGoogleLoginRequest.missingChallenge',
      title: 'stops when the SDK supplies no usable code challenge',
      condition: 'The SDK returns a verifier without a usable challenge.',
      expectedResult: 'Returns only login-request-failed without constructing a consent URL.',
      patterns: {
        omitted: { label: 'missing challenge', condition: 'The challenge property is absent.' },
        empty: { label: 'empty challenge', condition: 'The challenge is an empty string.' },
      },
    },
    proofError: {
      id: 'unit.createGoogleLoginRequest.proofError',
      title: 'reports a verifier generation failure',
      condition: 'Verifier generation rejects with a diagnostic.',
      expectedResult: 'Returns only login-request-failed.',
    },
    urlError: {
      id: 'unit.createGoogleLoginRequest.urlError',
      title: 'reports a consent URL generation failure',
      condition: 'The SDK throws while constructing the URL.',
      expectedResult: 'Returns only login-request-failed.',
    },
  },
} as const satisfies CaseSuite
