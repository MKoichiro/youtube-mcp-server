import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const formatValidationIssuesSuite = {
  testFile: 'test/unit/formatValidationIssues.test.ts',
  cases: {
    pathFormatting: {
      id: 'unit.validation.pathFormatting',
      title: 'formats paths from the validation root',
      condition: 'A path identifies the root, an array element, or a nested property.',
      expectedResult: 'The display path starts with "$" and joins path elements with dots.',
      patterns: {
        rootWithoutParent: {
          label: 'the validation root',
          condition: 'The path is empty.',
          expectedResult: 'The result is "$".',
        },
        arrayFromRoot: {
          label: 'an array element from the root',
          condition: 'The path is [0, "width"].',
          expectedResult: 'The result is "$.0.width".',
        },
        nestedFromRoot: {
          label: 'a nested path from the root',
          condition: 'The path is ["items", 0, "snippet"].',
          expectedResult: 'The result is "$.items.0.snippet".',
        },
      },
    },
    pathImmutability: {
      id: 'unit.validation.pathImmutability',
      title: 'stringifies keys without modifying the input path array',
      condition: 'A frozen path contains a dotted key, a Symbol, and an array index.',
      expectedResult:
        'Keys are stringified and joined without JSONPath escaping or modifying the input path.',
    },
    orderedDetails: {
      id: 'unit.validation.orderedDetails',
      title: 'preserves issue order and multiple issues at the same path without adding a summary',
      condition: 'Zod reports multiple issues, including two at the same path.',
      expectedResult:
        'All issues remain in order with their individual messages and formatted paths; no summary is added.',
    },
    rootDetails: {
      id: 'unit.validation.rootDetails',
      title: 'uses the root marker for issues at the validation root',
      condition: 'An issue has an empty path.',
      expectedResult: 'The detail path is "$".',
    },
    basePathDetails: {
      id: 'unit.validation.basePathDetails',
      title: 'prefixes issue paths with the location of a partly validated value',
      condition: 'A value inside a larger response is validated separately.',
      expectedResult: 'The detail path starts from the response root, not the validated value.',
    },
    emptyDetails: {
      id: 'unit.validation.emptyDetails',
      title: 'returns an empty array when there are no issues',
      condition: 'The Zod error contains no issues.',
      expectedResult: 'The returned details array is empty.',
    },
    detailsImmutability: {
      id: 'unit.validation.detailsImmutability',
      title: 'keeps the original issues unchanged when returned details are modified',
      condition: 'A caller changes a returned detail object.',
      expectedResult: 'Original Zod issues and subsequent detail conversions remain unchanged.',
    },
  },
} as const satisfies CaseSuite
