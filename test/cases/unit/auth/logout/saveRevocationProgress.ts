import type { CaseSuite } from '#test/cases/types'

/** Verify the state persisted after confirming refresh token revocation. */
export const saveRevocationProgressSuite = {
  testFile: 'test/unit/auth/logout/saveRevocationProgress.test.ts',
  cases: {
    remaining: {
      id: 'unit.saveRevocationProgress.remaining',
      title: 'removes the confirmed token and preserves the remaining order',
      condition: 'Other pending tokens remain after confirmation.',
      expectedResult:
        'Writes the revoking state once with all occurrences of the confirmed token removed and leaves the input unchanged.',
      patterns: {
        middle: { label: 'middle token', condition: 'The confirmed token is between two others.' },
        duplicate: {
          label: 'repeated token',
          condition: 'The confirmed token and another pending token both occur twice.',
        },
      },
    },
    complete: {
      id: 'unit.saveRevocationProgress.complete',
      title: 'retains only the settings in an empty ready state after the final confirmation',
      condition: 'All pending entries refer to the token whose revocation was confirmed.',
      expectedResult:
        'Writes the ready state with the original client settings, no registrations and no active ID.',
      patterns: {
        last: { label: 'final token', condition: 'A single token remains.' },
        duplicate: { label: 'repeated final token', condition: 'The same token appears twice.' },
      },
    },
    unknownToken: {
      id: 'unit.saveRevocationProgress.unknownToken',
      title: 'rejects a confirmed token outside the pending list',
      condition: 'The caller reports a token that was never pending in this record.',
      expectedResult: 'Throws a fixed RangeError without writing or exposing a token.',
    },
    invalidState: {
      id: 'unit.saveRevocationProgress.invalidState',
      title: 'stops before writing if the resulting record cannot be encoded',
      condition: 'The stored client ID is empty and another token remains pending.',
      expectedResult:
        'Returns AUTH_STORE_RECORD_INVALID with the invalid-state reason without writing.',
    },
    retry: {
      id: 'unit.saveRevocationProgress.retry',
      title: 'returns a failed write and can save the same confirmation on retry',
      condition: 'The first write fails and the caller retries using the same stored state.',
      expectedResult:
        'The first result is the original failure. The retry succeeds and writes the same remaining record.',
    },
  },
} as const satisfies CaseSuite
