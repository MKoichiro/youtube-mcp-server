import type { CaseSuite } from '#test/cases/types'

/** Validate and classify the login response returned by the browser. */
export const parseLoginCallbackSuite = {
  testFile: 'test/unit/auth/login/callback/parseLoginCallback.test.ts',
  cases: {
    code: {
      id: 'unit.parseLoginCallback.code',
      title: 'returns the decoded authorization code unchanged',
      condition: 'A single matching state and one code are present.',
      expectedResult: 'Returns the original decoded code.',
      patterns: {
        plain: { label: 'single code', condition: 'The response contains a simple code.' },
        opaque: {
          label: 'opaque code with extra fields',
          condition:
            'The code contains encoded spaces and punctuation. An unrelated field is present.',
        },
      },
    },
    error: {
      id: 'unit.parseLoginCallback.error',
      title: 'classifies the authorization error returned by Google',
      condition:
        'There is one matching state and one error. The response also supplies a description.',
      expectedResult:
        'Returns the corresponding AppError with empty params and no cause. Its message excludes the state, provider error and description.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'The authorization server reports access_denied.',
          expectedResult: 'Returns AUTH_CONSENT_DENIED (3220) with empty params and no cause.',
        },
        other: {
          label: 'another error',
          condition: 'The authorization server reports a different error.',
          expectedResult: 'Returns AUTH_CONSENT_FAILED (3221) with empty params and no cause.',
        },
      },
    },
    state: {
      id: 'unit.parseLoginCallback.state',
      title: 'checks state before interpreting the outcome',
      condition: 'The callback cannot be associated with this login.',
      expectedResult:
        'Returns AUTH_CALLBACK_INVALID (3219) with only state-mismatch in params.reason and no cause. The message excludes callback values.',
      patterns: {
        missing: { label: 'missing state', condition: 'A code is supplied without state.' },
        empty: { label: 'empty state', condition: 'The supplied state is empty.' },
        different: {
          label: 'different state',
          condition: 'A refusal carries another login state.',
        },
        duplicate: { label: 'duplicate state', condition: 'Both copies match the expected state.' },
        conflicting: {
          label: 'conflicting states',
          condition: 'One state matches and one differs. Both code and error are present.',
        },
        emptyExpected: {
          label: 'empty expected state',
          condition: 'Both the expected state and the supplied state are empty.',
        },
      },
    },
    malformed: {
      id: 'unit.parseLoginCallback.malformed',
      title: 'rejects an ambiguous or incomplete outcome',
      condition: 'There is exactly one matching state.',
      expectedResult:
        'Returns AUTH_CALLBACK_INVALID (3219) with only invalid-parameters in params.reason and no cause. The message excludes callback values.',
      patterns: {
        neither: { label: 'no outcome', condition: 'Both code and error are absent.' },
        both: { label: 'code and error', condition: 'The response contains both fields.' },
        emptyExtra: {
          label: 'empty extra field',
          condition: 'A valid code is accompanied by an empty error.',
        },
        emptyCode: { label: 'empty code', condition: 'There is exactly one empty code.' },
        blankCode: { label: 'blank code', condition: 'There is one whitespace-only code.' },
        emptyError: { label: 'empty error', condition: 'There is exactly one empty error.' },
        blankError: { label: 'blank error', condition: 'There is one whitespace-only error.' },
        duplicateCode: {
          label: 'duplicate code',
          condition: 'Two identical code parameters are present.',
        },
        duplicateError: {
          label: 'duplicate error',
          condition: 'Two identical error parameters are present.',
        },
      },
    },
  },
} as const satisfies CaseSuite
