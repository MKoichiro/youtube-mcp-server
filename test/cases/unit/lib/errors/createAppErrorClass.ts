import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createAppErrorClassSuite = {
  testFile: 'test/unit/lib/errors/createAppErrorClass.test.ts',
  cases: {
    independentDefinitions: {
      id: 'unit.createAppError.independentDefinitions',
      title: 'keeps separate definitions and constructors independent',
      condition:
        'Two generated error classes define REQUEST_FAILED with different codes, levels, and templates.',
      expectedResult:
        "Each instance belongs only to its own generated class and uses that class's code, level, and formatted message.",
    },
    inferredTypes: {
      id: 'unit.createAppError.inferredTypes',
      title: 'infers the allowed names and levels from each definition',
      condition: 'Storage and delivery error classes have different declared names and levels.',
      expectedResult:
        'Constructor names and instance levels are inferred as the exact literal unions from each definition.',
    },
    messageSelection: {
      id: 'unit.createAppError.messageSelection',
      title: 'interpolates the template selected for the supplied params',
      condition: 'A read error defines a default template and a selector for a locked resource.',
      expectedResult:
        'Formats the chosen template with the original params and retains their reference.',
      patterns: {
        selected: {
          label: 'alternative template',
          condition: 'The selector returns a template with a resource placeholder.',
          expectedResult: 'Formats the alternative template as Unlock archive first.',
        },
        fallback: {
          label: 'default template',
          condition: 'The selector returns undefined for a resource that is not locked.',
          expectedResult: 'Formats the default template as Cannot read archive.',
        },
      },
    },
    missingPlaceholder: {
      id: 'unit.errors.missingPlaceholder',
      title: 'preserves missing placeholders without inventing parameter values',
      condition: 'A generic storage error receives a retry delay without the resource parameter.',
      expectedResult:
        'The resource placeholder remains literal and the supplied params object is retained.',
    },
    formattingFailure: {
      id: 'unit.errors.formattingFailure',
      title: 'propagates a parameter formatting error unchanged',
      condition: 'String conversion of a generic storage error resource parameter throws.',
      expectedResult: 'The original conversion error propagates unchanged.',
    },
  },
} as const satisfies CaseSuite
