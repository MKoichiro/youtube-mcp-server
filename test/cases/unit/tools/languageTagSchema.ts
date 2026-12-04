import type { CaseSuite } from '#test/cases/types'

/** Validate a standalone tool language tag before any tool-specific optional handling. */
export const languageTagSchemaSuite = {
  testFile: 'test/unit/tools/languageTagSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.languageTagSchema.accepted',
      title: 'preserves the spelling of tags accepted by Intl',
      condition: 'A single string has valid language tag syntax.',
      expectedResult: 'Returns the supplied string with its spelling intact.',
      patterns: {
        language: { label: 'language only', condition: 'The tag contains only a language.' },
        scriptRegion: {
          label: 'script and region',
          condition: 'The tag includes both a script and a region.',
        },
        mixedCase: {
          label: 'non-canonical case',
          condition: 'The supplied letter case differs from the canonical tag.',
        },
        unlisted: {
          label: 'unlisted language',
          condition: 'Intl accepts the string english as a language tag.',
        },
      },
    },
    malformed: {
      id: 'unit.languageTagSchema.malformed',
      title: 'rejects malformed tags with examples of valid syntax',
      condition: 'The caller supplies a string with invalid tag syntax.',
      expectedResult: 'Validation reports the language tag format error at the root.',
      patterns: {
        empty: { label: 'empty string', condition: 'The string has no characters.' },
        surroundingSpace: {
          label: 'surrounding spaces',
          condition: 'Spaces surround a valid tag.',
        },
        underscore: {
          label: 'underscore separator',
          condition: 'An underscore separates the language and region.',
        },
      },
    },
    nonString: {
      id: 'unit.languageTagSchema.nonString',
      title: 'requires a single string',
      condition: 'The supplied value is not a string.',
      expectedResult: 'Validation reports a type error at the root.',
      patterns: {
        localeList: {
          label: 'locale list',
          condition: 'An array contains one valid language tag.',
        },
        null: { label: 'null', condition: 'The caller supplies null.' },
        undefined: { label: 'undefined', condition: 'The caller supplies undefined.' },
      },
    },
  },
} as const satisfies CaseSuite
