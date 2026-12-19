import type { CaseSuite } from '#test/cases/types'

/** Public and owner projections, description limits and their output contracts. */
export const projectChannelInfoSuite = {
  testFile: 'test/unit/tools/channelInfo/projectChannelInfo.test.ts',
  cases: {
    visibility: {
      id: 'unit.projectChannelInfo.visibility',
      title: 'reserves hidden counts and private fields for the owner',
      condition:
        'The same row includes a hidden subscriber count, owner fields and exact decimal counts.',
      expectedResult:
        'The public result excludes owner data while the owner keeps all three fields and the count.',
    },
    translations: {
      id: 'unit.projectChannelInfo.translations',
      title: 'limits every language independently',
      condition:
        'The original text has 501 characters, one translation has exactly 500 and another has no description.',
      expectedResult: 'Only the original is shortened and missing text is null with a false flag.',
    },
    limits: {
      id: 'unit.projectChannelInfo.limits',
      title: 'applies one limit to each description',
      condition: 'The same string contains a combining sequence, emoji, whitespace and a newline.',
      expectedResult: 'The original and translated descriptions follow the same rule.',
      patterns: {
        full: {
          label: 'full',
          condition: 'Minus one keeps the text intact.',
        },
        short: {
          label: 'short',
          condition: 'Two characters keep a combined letter and an emoji.',
        },
        none: {
          label: 'omitted',
          condition: 'Zero omits both keys while preserving the title.',
        },
        empty: {
          label: 'empty',
          condition: 'An empty description is present and complete.',
        },
      },
    },
    optional: {
      id: 'unit.projectChannelInfo.optional',
      title: 'keeps missing, empty and zero distinct',
      condition: 'Only a channel ID and an empty Liked videos playlist ID are available.',
      expectedResult:
        'No missing count becomes zero, empty collections are preserved and the translations key depends on the flag.',
    },
    invalid: {
      id: 'unit.projectChannelInfo.invalid',
      title: 'checks output consistency',
      condition: 'An otherwise valid result is changed after projection.',
      expectedResult: 'The Zod output schema rejects the invalid data.',
      patterns: {
        owner: {
          label: 'private fields',
          condition: 'Public output includes ownerOnly.',
        },
        hidden: {
          label: 'hidden count',
          condition: 'The public result contains a hidden count.',
        },
        description: {
          label: 'missing flag',
          condition: 'The original description has no flag.',
        },
        flag: {
          label: 'missing description',
          condition: 'Only a truncation flag is present.',
        },
        translated: {
          label: 'translated description',
          condition: 'A translation has no flag.',
        },
        nullText: {
          label: 'missing text',
          condition: 'A null description is marked truncated.',
        },
        url: {
          label: 'wrong URL',
          condition: 'The URL names another channel.',
        },
        count: {
          label: 'wrong count',
          condition: 'A count is a number.',
        },
        both: {
          label: 'ambiguous result',
          condition: 'An entry includes both data and an error.',
        },
        neither: {
          label: 'absent outcome',
          condition: 'An entry contains neither data nor an error.',
        },
      },
    },
    ownerContract: {
      id: 'unit.projectChannelInfo.ownerContract',
      title: 'requires owner fields on the owner tool',
      condition:
        'The owner response is missing a required key or contains an unpaired description.',
      expectedResult: 'The public-only shape and incomplete owner objects fail both validators.',
    },
  },
} as const satisfies CaseSuite
