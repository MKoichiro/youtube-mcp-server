import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const caseCatalogSuite = {
  testFile: 'test/unit/cases/catalog.test.ts',
  cases: {
    joinsByKey: {
      id: 'unit.caseCatalog.joinsByKey',
      title: 'joins patterns by name while preserving data references and descriptions',
      condition:
        'Runtime data is supplied in a different order and one pattern overrides the shared expectation.',
      expectedResult:
        'Rows follow catalog order, retain their original data, and contain the correct IDs, conditions, and expectations without mutation.',
    },
    preservesUndefined: {
      id: 'unit.caseCatalog.preservesUndefined',
      title: 'keeps an explicitly undefined value as valid case data',
      condition: 'A declared pattern has an own data property whose value is undefined.',
      expectedResult:
        'The pattern produces a row whose data remains undefined instead of being treated as missing.',
    },
    rejectsMissingKeys: {
      id: 'unit.caseCatalog.rejectsMissingKeys',
      title: 'rejects missing runtime data keys',
      condition: 'A declared pattern has no corresponding runtime data property.',
      expectedResult:
        'Type checking rejects the call and runtime validation reports the missing key before any row is returned.',
    },
    rejectsExtraKeys: {
      id: 'unit.caseCatalog.rejectsExtraKeys',
      title: 'rejects undeclared runtime data keys',
      condition: 'Runtime data contains a key that is not declared as a pattern.',
      expectedResult:
        'Type checking rejects the call and runtime validation reports the extra key rather than silently ignoring it.',
    },
    rejectsInheritedKeys: {
      id: 'unit.caseCatalog.rejectsInheritedKeys',
      title: 'does not use inherited properties to fill missing case data',
      condition: 'The required runtime data key exists only on the prototype.',
      expectedResult:
        'The key is reported as missing because each pattern requires an own data property.',
    },
    listsNestedCases: {
      id: 'unit.caseCatalog.listsNestedCases',
      title: 'lists nested cases and expands each pattern with its source file',
      condition: 'A catalog contains a standalone case and a nested group with two named patterns.',
      expectedResult:
        'Three descriptions are returned in definition order with distinct IDs, the source file, and no runtime data.',
    },
    fullParameterizedTitle: {
      id: 'unit.caseCatalog.fullParameterizedTitle',
      title: 'preserves the full identifier and description in parameterized test names',
      condition: 'A parameterized test uses a name longer than the default interpolation limit.',
      expectedResult:
        'The registered Vitest name ends with the complete catalog name, including its full identifier.',
      patterns: {
        longNamedPattern: {
          label: 'a long catalog identifier and description',
          condition: 'The identifier alone exceeds forty characters.',
        },
      },
    },
    validatesCatalog: {
      id: 'unit.caseCatalog.validatesCatalog',
      title: 'keeps catalog identifiers unique and descriptions complete',
      condition:
        'All unit, integration, and E2E descriptions are enumerated without importing test modules.',
      expectedResult:
        'Every ID is unique and belongs to its category; each English description is nonempty and points to an existing test file.',
    },
  },
} as const satisfies CaseSuite
