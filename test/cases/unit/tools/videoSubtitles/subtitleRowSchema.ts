import type { CaseSuite } from '#test/cases/types'

/** Require a complete public subtitle row with a reason appropriate to its status. */
export const subtitleRowSchemaSuite = {
  testFile: 'test/unit/tools/videoSubtitles/subtitleRowSchema.test.ts',
  cases: {
    valid: {
      id: 'unit.subtitleRowSchema.valid',
      title: 'preserves all public fields of a valid row',
      condition: 'All four fields are present.',
      expectedResult: 'Accepts the row unchanged.',
      patterns: {
        candidate: { label: 'candidate', condition: 'An automatic candidate has a null reason.' },
        format: { label: 'unsupported', condition: 'A manual track lacks a supported format.' },
        url: {
          label: 'missing URL',
          condition: 'A manual track has no known language or download URL.',
        },
      },
    },
    missing: {
      id: 'unit.subtitleRowSchema.missing',
      title: 'rejects an incomplete row',
      condition: 'A required field is omitted.',
      expectedResult: 'Rejects the row even if the missing field allows null.',
      patterns: {
        language: { label: 'language', condition: 'The language is missing.' },
        subtitleType: { label: 'kind', condition: 'The subtitle kind is missing.' },
        status: { label: 'status', condition: 'The download status is missing.' },
        unavailableReason: { label: 'reason', condition: 'The reason is missing.' },
      },
    },
    invalid: {
      id: 'unit.subtitleRowSchema.invalid',
      title: 'rejects inconsistent or private data',
      condition: 'A row has an invalid field or an internal property.',
      expectedResult: 'Rejects the row.',
      patterns: {
        candidate: {
          label: 'candidate reason',
          condition: 'A candidate has an unavailability reason.',
        },
        unavailable: { label: 'absent reason', condition: 'An unavailable row has a null reason.' },
        reason: { label: 'unknown reason', condition: 'The reason code is not recognized.' },
        language: { label: 'language', condition: 'The language is not in canonical form.' },
        unknown: {
          label: 'unknown language',
          condition: 'An undetermined language is given as a tag.',
        },
        kind: { label: 'unknown type', condition: 'The subtitle kind is translated.' },
        status: { label: 'unknown status', condition: 'The status is not recognized.' },
        privateData: {
          label: 'internal data',
          condition: 'The row includes a source tag and a URL.',
        },
      },
    },
  },
} as const satisfies CaseSuite
