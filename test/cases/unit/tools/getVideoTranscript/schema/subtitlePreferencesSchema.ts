import type { CaseSuite } from '#test/cases/types'

/** Validate and canonicalize preferences before subtitle selection. */
export const subtitlePreferencesSchemaSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/schema/subtitlePreferencesSchema.test.ts',
  cases: {
    canonical: {
      id: 'unit.subtitlePreferencesSchema.canonical',
      title: 'keeps the first occurrence of each canonical language',
      condition: 'A repeated regional tag precedes its broader language and a language alias.',
      expectedResult: 'Keeps distinct preferences in order without changing the original array.',
    },
    accepted: {
      id: 'unit.subtitlePreferencesSchema.accepted',
      title: 'allows each preference to be omitted independently',
      condition: 'Only the selected preferences are present.',
      expectedResult: 'Preserves the specified values and leaves missing properties absent.',
      patterns: {
        neither: {
          label: 'no restrictions',
          condition: 'Both preferences are omitted.',
        },
        type: {
          label: 'automatic only',
          condition: 'Only the subtitle kind is present.',
        },
        language: {
          label: 'language only',
          condition: 'One language is requested.',
        },
      },
    },
    rejected: {
      id: 'unit.subtitlePreferencesSchema.rejected',
      title: 'rejects the complete input when a preference is invalid',
      condition: 'One preference violates the input contract.',
      expectedResult: 'Rejects the request without dropping or replacing the invalid value.',
      patterns: {
        empty: {
          label: 'no languages',
          condition: 'The language list is empty.',
        },
        single: {
          label: 'plain string',
          condition: 'A language is supplied directly.',
        },
        missing: {
          label: 'undefined languages',
          condition: 'The languages property is explicitly undefined.',
        },
        nullList: {
          label: 'null languages',
          condition: 'The languages value is null.',
        },
        wrongType: {
          label: 'non-string tag',
          condition: 'A later entry is a number.',
        },
        invalid: {
          label: 'malformed tag',
          condition: 'A later tag has an underscore separator.',
        },
        spaces: {
          label: 'padded tag',
          condition: 'An otherwise valid tag has surrounding spaces.',
        },
        undetermined: {
          label: 'undetermined language',
          condition: 'The second language is undetermined.',
        },
        regionOnly: {
          label: 'undetermined with region',
          condition: 'Only the region is known.',
        },
        kind: {
          label: 'unsupported kind',
          condition: 'The kind is neither manual nor automatic.',
        },
        nullKind: {
          label: 'null kind',
          condition: 'The kind is null.',
        },
        undefinedKind: {
          label: 'undefined kind',
          condition: 'The kind is explicitly undefined.',
        },
      },
    },
    schema: {
      id: 'unit.subtitlePreferencesSchema.schema',
      title: 'exposes the original array and enum in JSON Schema',
      condition: 'The fields are exported as input for an initial request.',
      expectedResult:
        'Requires at least one string in a supplied array and allows only the two known kinds.',
    },
  },
} as const satisfies CaseSuite
