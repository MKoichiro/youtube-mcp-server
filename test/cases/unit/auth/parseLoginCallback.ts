import type { CaseSuite } from '#test/cases/types'

/** ブラウザーから戻ったログイン応答の照合・判定条件． */
export const parseLoginCallbackSuite = {
  testFile: 'test/unit/auth/parseLoginCallback.test.ts',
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
      title: 'maps the authorization error to a stable reason',
      condition:
        'There is one matching state and one error. The response also supplies a description.',
      expectedResult: 'Returns only the mapped reason.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'The authorization server reports access_denied.',
          expectedResult: 'Returns only access-denied.',
        },
        other: {
          label: 'another error',
          condition: 'The authorization server reports a different error.',
          expectedResult: 'Returns only authorization-failed.',
        },
      },
    },
    state: {
      id: 'unit.parseLoginCallback.state',
      title: 'checks state before interpreting the outcome',
      condition: 'The callback cannot be associated with this login.',
      expectedResult: 'Returns only state-mismatch.',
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
      expectedResult: 'Returns only invalid-callback.',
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
