import type { CaseSuite } from '#test/cases/types'

export const projectSubscriptionSuite = {
  testFile: 'test/unit/tools/subscriptions/projectSubscription.test.ts',
  cases: {
    roles: {
      id: 'unit.projectSubscription.roles',
      title: 'separates subscriber and destination',
      condition:
        'A subscription has three distinct identifiers, both descriptions and an approximate zero count.',
      expectedResult:
        'The subscriber and target have independent text limits, intact graphemes and separate output fields.',
    },
    missing: {
      id: 'unit.projectSubscription.missing',
      title: 'preserves unknown values',
      condition: 'Display fields are missing, empty or limited to an ID.',
      expectedResult:
        'Unreported values stay null. An ID alone supplies no subscriber display data and empty strings are preserved.',
    },
    flags: {
      id: 'unit.projectSubscription.flags',
      title: 'reports only recognized content and activity flags',
      condition: 'The API supplies content details.',
      expectedResult: 'The result uses only known flags and activity types.',
      patterns: {
        zero: {
          label: 'no new content',
          condition: 'The value is zero with uploads only.',
          expectedResult: 'The flag is false and the activity is uploads.',
        },
        one: {
          label: 'new content',
          condition: 'The value is one with all activity.',
          expectedResult: 'The flag is true and the activity is all.',
        },
        unknown: {
          label: 'unknown values',
          condition: 'The number is two and the activity is unrecognized.',
          expectedResult: 'Both values are null.',
        },
        empty: {
          label: 'unavailable',
          condition: 'Both values are null.',
          expectedResult: 'Both fields remain null.',
        },
      },
    },
    contract: {
      id: 'unit.projectSubscription.contract',
      title: 'validates both shared output contracts',
      condition:
        'The description limit is zero or unlimited. Invalid pairs and a mismatched URL are also supplied.',
      expectedResult:
        'Runtime and JSON validation enforce the description keys together. Runtime validation also checks the URL.',
    },
  },
} as const satisfies CaseSuite
