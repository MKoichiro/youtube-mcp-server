import type { CaseSuite } from '#test/cases/types'

/** Check the terminal's channel choices against the ID currently in use. */
export const buildChannelChoicesSuite = {
  testFile: 'test/unit/auth/channelSelection/buildChannelChoices.test.ts',
  cases: {
    choices: {
      id: 'unit.buildChannelChoices.choices',
      title: 'returns only the display fields in registration order',
      condition: 'Two channels share a name, and a third has no display name.',
      expectedResult:
        'Each choice has only its ID, display name and active flag. The input is unchanged.',
      patterns: {
        sameName: {
          label: 'same name',
          condition: 'The second of the two channels with the same name is active.',
        },
        missingName: {
          label: 'missing name',
          condition: 'The channel with no display name is active.',
        },
      },
    },
    empty: {
      id: 'unit.buildChannelChoices.empty',
      title: 'returns no choices when there are no registrations',
      condition: 'The client settings exist, with no registered channels and no active ID.',
      expectedResult: 'The list of choices is empty.',
    },
  },
} as const satisfies CaseSuite
