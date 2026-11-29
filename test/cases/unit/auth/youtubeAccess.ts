import type { CaseSuite } from '#test/cases/types'

/** Determine YouTube access from the scopes granted to an access token. */
export const youtubeAccessSuite = {
  testFile: 'test/unit/auth/youtubeAccess.test.ts',
  cases: {
    readOnly: {
      id: 'unit.youtubeAccess.readOnly',
      title: 'allows reading with the YouTube read-only scope',
      condition: 'The granted scopes include the read-only URI.',
      expectedResult: 'Returns readOnly.',
      patterns: {
        alone: { label: 'read-only scope', condition: 'Only the read-only scope is present.' },
        withOther: {
          label: 'unrelated scopes',
          condition: 'The read-only scope appears between email and profile scopes.',
        },
      },
    },
    readWrite: {
      id: 'unit.youtubeAccess.readWrite',
      title: 'allows reading and writing with the YouTube force-ssl scope',
      condition: 'The granted scopes include the force-ssl URI.',
      expectedResult: 'Returns readWrite.',
      patterns: {
        alone: { label: 'write scope', condition: 'Only the write scope is present.' },
        readFirst: {
          label: 'read first',
          condition: 'The read-only scope precedes the write scope.',
        },
        writeFirst: {
          label: 'write first',
          condition: 'The write scope precedes the read-only scope.',
        },
        repeated: {
          label: 'repeated scope',
          condition: 'The write scope occurs twice alongside an email scope.',
        },
      },
    },
    denied: {
      id: 'unit.youtubeAccess.denied',
      title: 'rejects scopes without a supported YouTube grant',
      condition: 'No entry exactly matches a supported scope URI.',
      expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED with code 3227.',
      patterns: {
        empty: { label: 'empty list', condition: 'The confirmed scope list is empty.' },
        unrelated: { label: 'unrelated scope', condition: 'Only an email scope is present.' },
        suffix: { label: 'extra suffix', condition: 'The read-only URI has an extra suffix.' },
        wrongCase: { label: 'wrong case', condition: 'The write URI uses uppercase letters.' },
        uppercaseRead: {
          label: 'uppercase read-only URI',
          condition: 'The read-only URI uses uppercase letters.',
        },
        tab: {
          label: 'tab inside a scope entry',
          condition: 'One entry contains email and the read-only URI joined by a tab.',
        },
        shortName: {
          label: 'short name',
          condition: 'Only the final component of the write URI is present.',
        },
      },
    },
  },
} as const satisfies CaseSuite
