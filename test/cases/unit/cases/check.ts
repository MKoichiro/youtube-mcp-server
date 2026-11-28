import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const caseCheckSuite = {
  testFile: 'test/unit/cases/check.test.ts',
  cases: {
    matchesIdentifiers: {
      id: 'unit.caseCheck.matchesIdentifiers',
      title: 'matches identifiers and files regardless of order or description text',
      condition:
        'Definitions and registrations have matching identifiers and files, but their order and descriptions differ.',
      expectedResult: 'Returns no problems without comparing description text or array positions.',
    },
    missingPattern: {
      id: 'unit.caseCheck.missingPattern',
      title: 'reports an individual pattern that has no registered test',
      condition: 'Two patterns are defined, but only one has a registered test.',
      expectedResult: 'Reports the missing pattern identifier and its expected test file.',
    },
    unknownIdentifier: {
      id: 'unit.caseCheck.unknownIdentifier',
      title: 'reports a registered identifier that has no definition',
      condition:
        'A matching registration is accompanied by a registration with an unknown identifier.',
      expectedResult: 'Reports the unknown identifier and its registered test file.',
    },
    duplicateDefinitions: {
      id: 'unit.caseCheck.duplicateDefinitions',
      title: 'reports duplicate definition identifiers before they can be overwritten',
      condition: 'Two definitions share the same identifier and one matching test is registered.',
      expectedResult: 'Reports the duplicate definition identifier.',
    },
    duplicateRegistrations: {
      id: 'unit.caseCheck.duplicateRegistrations',
      title: 'reports duplicate registered identifiers',
      condition: 'Two registered tests share an identifier that is defined once.',
      expectedResult: 'Reports the duplicate identifier and both registered files.',
      patterns: {
        sameFile: {
          label: 'within one file',
          condition: 'Both registrations belong to the expected file.',
        },
        differentFile: {
          label: 'across different files',
          condition: 'The second registration belongs to a different file.',
          expectedResult: 'Reports both the duplicate identifier and the unexpected file.',
        },
      },
    },
    wrongFile: {
      id: 'unit.caseCheck.wrongFile',
      title: 'reports an identifier registered in an unexpected file',
      condition: 'A defined identifier is registered once, but in a different test file.',
      expectedResult:
        'Reports the expected and actual files without treating the identifier as missing.',
    },
    invalidIdentifierPrefix: {
      id: 'unit.caseCheck.invalidIdentifierPrefix',
      title: 'reports test names without a valid leading identifier',
      condition: 'A registration name does not follow the required identifier prefix format.',
      expectedResult:
        'Reports the invalid registration name and the definition whose identifier remains unregistered.',
      patterns: {
        absent: {
          label: 'no identifier',
          condition: 'The name contains no bracketed identifier.',
        },
        embedded: {
          label: 'an identifier inside the description',
          condition: 'A bracketed identifier appears after description text.',
        },
        empty: {
          label: 'an empty identifier',
          condition: 'The leading brackets contain no identifier.',
        },
        whitespace: {
          label: 'an identifier containing whitespace',
          condition: 'The leading identifier contains a space.',
        },
        missingSeparator: {
          label: 'no separator after the identifier',
          condition: 'The description immediately follows the closing bracket without a space.',
        },
      },
    },
    collectsProblems: {
      id: 'unit.caseCheck.collectsProblems',
      title: 'reports independent registration problems together',
      condition:
        'Registrations contain an unknown identifier, a wrong file, and a name without an identifier, while another definition is missing.',
      expectedResult: 'Returns all four problems instead of stopping at the first mismatch.',
    },
    immutableInput: {
      id: 'unit.caseCheck.immutableInput',
      title: 'checks frozen inputs without mutation or retained state',
      condition:
        'Definitions, registrations, and their arrays are frozen, and the same mismatch is checked twice.',
      expectedResult: 'Inputs remain unchanged and both calls return the same file mismatch.',
    },
    emptyLists: {
      id: 'unit.caseCheck.emptyLists',
      title: 'returns no comparison problems for two empty lists',
      condition: 'Neither definitions nor registrations are supplied.',
      expectedResult:
        'Returns an empty problem list; rejecting zero collected tests is the CLI responsibility.',
    },
  },
} as const satisfies CaseSuite
