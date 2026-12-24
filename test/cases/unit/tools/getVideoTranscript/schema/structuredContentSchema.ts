import type { CaseSuite } from '#test/cases/types'

/** Validate public transcript page fields and segments combining splits with partial errors. */
export const getVideoTranscriptOutputSchemaSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/schema/structuredContentSchema.test.ts',
  cases: {
    noMatch: {
      id: 'unit.getVideoTranscriptOutputSchema.noMatch',
      title: 'accepts only a standalone 3119 failure body alongside successful pages',
      condition: 'The supplied object is a complete alternative list, a hybrid or another error.',
      expectedResult:
        'Accepts the 3119 body and rejects mixed fields, empty lists and other codes.',
    },
    validPage: {
      id: 'unit.getVideoTranscriptOutputSchema.validPage',
      title: 'preserves the page and its subtitle data',
      condition: 'The page contains the five public fields.',
      expectedResult: 'Returns all supplied fields and values unchanged.',
      patterns: {
        emptyFinal: {
          label: 'empty final',
          condition:
            'The final page has no segments, an unknown language, and automatic subtitles.',
        },
        mixed: {
          label: 'mixed',
          condition:
            'A manual subtitle page with a continuation includes whole and split segments, each with and without a conversion error.',
        },
        timingError: {
          label: 'timing error',
          condition:
            'Both times are available but reversed, and the error describes that condition.',
        },
        unreadableText: {
          label: 'unreadable text',
          condition:
            'The complete segment contains null times and null text with a conversion error.',
        },
      },
    },
    missingField: {
      id: 'unit.getVideoTranscriptOutputSchema.missingField',
      title: 'requires each top-level field',
      condition: 'One field is missing from a valid page.',
      expectedResult: 'Rejects the page.',
      patterns: {
        videoId: {
          label: 'video ID',
          condition: 'The video ID is omitted.',
        },
        language: {
          label: 'language',
          condition: 'The subtitle language is omitted.',
        },
        subtitleType: {
          label: 'subtitle type',
          condition: 'The subtitle type is omitted.',
        },
        segments: {
          label: 'segments',
          condition: 'The segments array is omitted.',
        },
        nextCursor: {
          label: 'next cursor',
          condition: 'The next cursor is omitted.',
        },
      },
    },
    invalidPage: {
      id: 'unit.getVideoTranscriptOutputSchema.invalidPage',
      title: 'rejects invalid page metadata and container types',
      condition: 'The segment list or page metadata violates the public schema.',
      expectedResult: 'Rejects the page.',
      patterns: {
        videoId: {
          label: 'video ID',
          condition: 'The video ID is a number.',
        },
        language: {
          label: 'language',
          condition: 'The language is a number.',
        },
        subtitleType: {
          label: 'subtitle type',
          condition: 'The type is neither manual nor automatic.',
        },
        segments: {
          label: 'segments',
          condition: 'The segment list is null.',
        },
        nextCursor: {
          label: 'next cursor',
          condition: 'The next cursor is a number.',
        },
        unknownField: {
          label: 'unknown field',
          condition: 'An extra top-level field is present.',
        },
      },
    },
    invalidSegment: {
      id: 'unit.getVideoTranscriptOutputSchema.invalidSegment',
      title: 'rejects segments outside the four published shapes',
      condition: 'One segment has invalid fields or a conflicting combination.',
      expectedResult: 'Rejects the entire page without dropping the invalid field.',
      patterns: {
        negativeStart: {
          label: 'negative start',
          condition: 'The start time is negative.',
        },
        negativeEnd: {
          label: 'negative end',
          condition: 'The end time is negative on a segment with an error.',
        },
        missingStart: {
          label: 'missing start',
          condition: 'The start time is omitted.',
        },
        missingEnd: {
          label: 'missing end',
          condition: 'The end time is omitted.',
        },
        missingText: {
          label: 'missing text',
          condition: 'The text is omitted.',
        },
        nullTime: {
          label: 'null time',
          condition: 'A time is null without a conversion error.',
        },
        nullText: {
          label: 'null text',
          condition: 'Text is null without a conversion error.',
        },
        nullFragment: {
          label: 'null fragment',
          condition: 'A fragment has null text even though it has an error.',
        },
        falsePartial: {
          label: 'false partial',
          condition: 'The partial flag is false.',
        },
        undefinedPartial: {
          label: 'undefined partial',
          condition: 'The partial flag is explicitly undefined.',
        },
        nullError: {
          label: 'null error',
          condition: 'The error is explicitly null.',
        },
        missingMessage: {
          label: 'missing message',
          condition: 'The error has no message.',
        },
        extraErrorField: {
          label: 'extra error field',
          condition: 'The error contains an extra field.',
        },
        extraSegmentField: {
          label: 'extra segment field',
          condition: 'The segment contains an extra field.',
        },
      },
    },
  },
} as const satisfies CaseSuite
