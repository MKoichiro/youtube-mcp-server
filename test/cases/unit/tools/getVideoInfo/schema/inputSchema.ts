import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const inputSchemaSuite = {
  testFile: 'test/unit/tools/getVideoInfo/schema/inputSchema.test.ts',
  cases: {
    acceptedLanguages: {
      id: 'unit.inputSchema.acceptedLanguages',
      title: 'accepts well-formed language tags without rewriting them',
      condition: 'The shared language is a well-formed BCP 47 language tag.',
      expectedResult: 'Validation succeeds and preserves the exact supplied string.',
      patterns: {
        languageOnly: {
          label: 'language only',
          condition: 'The language is ja.',
        },
        languageAndRegion: {
          label: 'language and region',
          condition: 'The language is en-US.',
        },
        languageAndScript: {
          label: 'language and script',
          condition: 'The language is zh-Hans.',
        },
        nonCanonicalCase: {
          label: 'non-canonical case',
          condition: 'The language is EN-us.',
        },
        wellFormedName: {
          label: 'well-formed language name',
          condition: 'The language is english, which is well-formed but not a registered code.',
        },
      },
    },
    rejectedLanguages: {
      id: 'unit.inputSchema.rejectedLanguages',
      title: 'rejects malformed language tags with an example of correct input',
      condition: 'The shared language is not a well-formed BCP 47 language tag.',
      expectedResult:
        'Validation fails at the language path with a message that names valid example tags.',
      patterns: {
        empty: {
          label: 'empty string',
          condition: 'The language is an empty string.',
        },
        whitespace: {
          label: 'whitespace',
          condition: 'The language is en US.',
        },
        underscore: {
          label: 'underscore',
          condition: 'The language is ja_JP.',
        },
        nonAscii: {
          label: 'non-ASCII text',
          condition: 'The language is written in Japanese characters.',
        },
        symbols: {
          label: 'symbols',
          condition: 'The language is ???.',
        },
      },
    },
  },
} as const satisfies CaseSuite
