import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const readAnalysisUsageSuite = {
  testFile: 'test/unit/gemini/readAnalysisUsage.test.ts',
  cases: {
    allCounts: {
      id: 'unit.readAnalysisUsage.allCounts',
      title: 'renames the logged token counts',
      condition:
        'The usage object has the six logged counts, total_tokens, and a per-modality list for cached tokens.',
      expectedResult:
        'Returns the six counts under camelCase keys, including zero counts, and leaves out the other fields.',
    },
    missingCounts: {
      id: 'unit.readAnalysisUsage.missingCounts',
      title: 'keeps every key when the response omits counts',
      condition: 'The usage object is empty.',
      expectedResult: 'Returns the six keys, each with the value undefined.',
    },
    invalidCounts: {
      id: 'unit.readAnalysisUsage.invalidCounts',
      title: 'treats each invalid count as absent without discarding the others',
      condition:
        'total_input_tokens is valid, the other counts are negative, fractional, a string, or null, and one per-modality entry has no tokens.',
      expectedResult:
        'Returns total_input_tokens and undefined for each invalid count and for the per-modality list.',
    },
    noUsage: {
      id: 'unit.readAnalysisUsage.noUsage',
      title: 'returns undefined without a usage object',
      condition: 'The usage of the interaction is absent or is not an object.',
      expectedResult: 'Returns undefined.',
      patterns: {
        absent: { label: 'absent', condition: 'The interaction has no usage key.' },
        nonObject: { label: 'not an object', condition: 'The usage is the string "27396".' },
      },
    },
  },
} as const satisfies CaseSuite
