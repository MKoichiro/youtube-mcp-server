import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const redactLogLineSuite = {
  testFile: 'test/unit/lib/logger/redactLogLine.test.ts',
  cases: {
    emptySecrets: {
      id: 'unit.redactLogLine.emptySecrets',
      title: 'returns the input unchanged when no secrets are configured',
      condition:
        'The secret list is empty and the input is invalid JSON with surrounding whitespace.',
      expectedResult:
        'The original input is returned without parsing or changing its line endings.',
    },
    escapedSecret: {
      id: 'unit.redactLogLine.escapedSecret',
      title: 'redacts a secret containing quotes and a backslash',
      condition: 'A JSON string value contains a secret that requires JSON escaping.',
      expectedResult:
        'The decoded secret is replaced with [Redacted], surrounding text remains, and the output is valid JSON followed by one newline.',
    },
    nestedValues: {
      id: 'unit.redactLogLine.nestedValues',
      title: 'redacts nested string values while preserving property names and other value types',
      condition:
        'Nested objects and arrays contain a secret, a property name matches the secret, and numbers, booleans, and null are present.',
      expectedResult:
        'Only matching portions of string values are redacted; property names, unrelated strings, and non-string values retain their content and types.',
    },
    multipleSecrets: {
      id: 'unit.redactLogLine.multipleSecrets',
      title: 'redacts every occurrence of multiple configured secrets',
      condition:
        'A string contains two different secrets, one occurs twice, and the secret list is frozen.',
      expectedResult: 'All three occurrences are redacted without modifying the secret list.',
    },
    lineEnding: {
      id: 'unit.redactLogLine.lineEnding',
      title: 'returns one JSON line when configured secrets do not occur',
      condition:
        'The secret list is not empty, but the formatted JSON input contains no match and has multiple trailing newlines.',
      expectedResult:
        'The unchanged JSON values are serialized into one line with one trailing newline.',
    },
    invalidJson: {
      id: 'unit.redactLogLine.invalidJson',
      title: 'propagates invalid JSON errors instead of returning the original input',
      condition: 'The input is incomplete JSON and the secret list is not empty.',
      expectedResult:
        'The function throws SyntaxError for the existing logging boundary to handle.',
    },
  },
} as const satisfies CaseSuite
