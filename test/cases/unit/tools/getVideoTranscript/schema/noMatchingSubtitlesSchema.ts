import type { CaseSuite } from '#test/cases/types'

/** Restrict structured transcript failures to complete, nonempty subtitle alternatives. */
export const noMatchingSubtitlesSchemaSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/schema/noMatchingSubtitlesSchema.test.ts',
  cases: {
    valid: {
      id: 'unit.noMatchingSubtitlesSchema.valid',
      title: 'accepts all alternatives from the current inventory',
      condition:
        'The requested language has no supported format and two automatic source tags refer to English.',
      expectedResult:
        'The complete public list contains one English alternative and one unavailable French row.',
    },
    invalid: {
      id: 'unit.noMatchingSubtitlesSchema.invalid',
      title: 'rejects a malformed no-match body',
      condition: 'A required property is missing, invalid or unexpected.',
      expectedResult: 'Rejects the complete response.',
      patterns: {
        code: {
          label: 'wrong code',
          condition: 'The error belongs to a different failure.',
        },
        message: {
          label: 'no message',
          condition: 'The public message is missing.',
        },
        noError: {
          label: 'no error',
          condition: 'A successful list has no error.',
        },
        noVideo: {
          label: 'no video',
          condition: 'The normalized video ID is missing.',
        },
        missingList: {
          label: 'no subtitles field',
          condition: 'The alternatives field is absent.',
        },
        empty: {
          label: 'empty list',
          condition: 'The alternatives contain no rows.',
        },
        row: {
          label: 'invalid row',
          condition: 'A candidate has an unavailable reason.',
        },
        extra: {
          label: 'mixed page',
          condition: 'A transcript cursor is added.',
        },
        private: {
          label: 'private field',
          condition: 'A download URL is added to a row.',
        },
      },
    },
    json: {
      id: 'unit.noMatchingSubtitlesSchema.json',
      title: 'publishes the fixed code and minimum list size',
      condition: 'The output schema is converted to JSON Schema.',
      expectedResult: 'Requires code 3119, one or more rows and all three top-level fields.',
    },
  },
} as const satisfies CaseSuite
