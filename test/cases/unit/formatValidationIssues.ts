import type { CaseSuite } from '../types.ts'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const formatValidationIssuesSuite = {
  testFile: 'test/unit/formatValidationIssues.test.ts',
  cases: {
    pathFormatting: {
      id: 'unit.validation.pathFormatting',
      title: 'formats relative paths with their parent paths',
      condition: 'A relative path is formatted with an omitted, empty, or non-empty parent path.',
      expectedResult: 'The display path follows the root marker and dot-joining rules.',
      patterns: {
        rootWithoutParent: {
          label: 'an empty path without a parent',
          condition: 'The path is empty and parentPath is undefined.',
          expectedResult: 'The result is "$".',
        },
        rootWithParent: {
          label: 'an empty path with a parent',
          condition: 'The path is empty and parentPath is "$.items".',
          expectedResult: 'The result is "$.items".',
        },
        rootWithEmptyParent: {
          label: 'an empty path with an empty parent',
          condition: 'The path and parentPath are both empty.',
          expectedResult: 'The result is an empty string.',
        },
        relativeWithoutParent: {
          label: 'a relative path without a parent',
          condition: 'The path is [0, "width"] and parentPath is undefined.',
          expectedResult: 'The result is "0.width".',
        },
        relativeWithEmptyParent: {
          label: 'a relative path with an empty parent',
          condition: 'The path is [0, "width"] and parentPath is empty.',
          expectedResult: 'The result is "0.width".',
        },
        nestedFromRoot: {
          label: 'a nested path from the root',
          condition: 'The path is ["items", 0, "snippet"] and parentPath is "$".',
          expectedResult: 'The result is "$.items.0.snippet".',
        },
        relativeWithParent: {
          label: 'a relative path with a parent',
          condition: 'The path is [0, "width"] and parentPath is "$.thumbnails".',
          expectedResult: 'The result is "$.thumbnails.0.width".',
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
      title: 'uses the parent path for root issues and defaults to the root marker when omitted',
      condition: 'A root issue is formatted with and without a parent path.',
      expectedResult: 'The detail path is the supplied parent or "$" when omitted.',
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
