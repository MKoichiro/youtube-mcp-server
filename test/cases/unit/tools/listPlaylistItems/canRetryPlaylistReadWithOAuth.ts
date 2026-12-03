import type { CaseSuite } from '#test/cases/types'

/** Verify the classifications that permit an initial API-key playlist read to use OAuth. */
export const canRetryPlaylistReadWithOAuthSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/canRetryPlaylistReadWithOAuth.test.ts',
  cases: {
    eligible: {
      id: 'unit.canRetryPlaylistReadWithOAuth.eligible',
      title: 'permits OAuth for a playlist that may be available to the selected channel',
      condition: 'The API-key attempt returned error 3206.',
      expectedResult: 'The predicate returns true.',
      patterns: {
        denied: { label: 'access denied', condition: 'The reason is access-denied.' },
        missing: { label: 'not found', condition: 'The reason is not-found.' },
      },
    },
    ineligible: {
      id: 'unit.canRetryPlaylistReadWithOAuth.ineligible',
      title: 'declines OAuth for other first-page failures',
      condition: 'The first API-key attempt fails.',
      expectedResult: 'The predicate returns false.',
      patterns: {
        unsupported: {
          label: 'unsupported playlist',
          condition: 'Error 3206 has an unsupported reason.',
        },
        invalidKey: { label: 'invalid key', condition: 'The key is rejected with HTTP 401.' },
        forbidden: {
          label: 'API restriction',
          condition: 'The API rejects the credentials with HTTP 403.',
        },
        quota: { label: 'quota exhausted', condition: 'The API project exceeds its quota.' },
        network: {
          label: 'network failure',
          condition: 'The request fails before receiving a response.',
        },
      },
    },
  },
} as const satisfies CaseSuite
