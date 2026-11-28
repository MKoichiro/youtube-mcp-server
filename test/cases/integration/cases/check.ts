import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const caseCheckSuite = {
  testFile: 'test/integration/cases/check.test.ts',
  cases: {
    collectsRegistrations: {
      id: 'integration.caseCheck.collectsRegistrations',
      title: 'collects nested patterns and skipped tests without executing test callbacks',
      condition:
        'The command runs from another directory against a temporary project with two each patterns, a skipped test, and a pending test; test bodies and lifecycle hooks throw if executed.',
      expectedResult:
        'The command exits with code 0, reports four matching registrations, and writes no error output.',
    },
    collectionErrors: {
      id: 'integration.caseCheck.collectionErrors',
      title: 'reports collection failures before comparing registrations',
      condition: 'The command collects a temporary project with a registration error.',
      expectedResult:
        'The command exits with code 1 and reports the collection error without reporting registration mismatches or success.',
      patterns: {
        module: {
          label: 'module evaluation failure',
          condition: 'The test module throws at its top level.',
        },
        suite: {
          label: 'suite registration failure',
          condition: 'A describe callback throws while registering tests.',
        },
        only: {
          label: 'focused test',
          condition: 'The test module registers an it.only test.',
        },
      },
    },
    missingRegistrations: {
      id: 'integration.caseCheck.missingRegistrations',
      title: 'fails when defined patterns are not registered',
      condition:
        'The temporary project defines two each patterns but registers only its skipped and pending tests.',
      expectedResult:
        'The command exits with code 1 and reports both missing pattern IDs with their relative test file path.',
    },
    noRegistrations: {
      id: 'integration.caseCheck.noRegistrations',
      title: 'rejects an empty collection before comparing registrations',
      condition: 'The temporary project contains definitions but no matching test files.',
      expectedResult:
        'The command exits with code 1 and reports that no tests were collected without reporting registration mismatches or success.',
    },
    unsupportedArguments: {
      id: 'integration.caseCheck.unsupportedArguments',
      title: 'rejects arguments instead of silently accepting a partial check',
      condition: 'The command receives a unit argument.',
      expectedResult:
        'The command exits with code 1, explains that arguments are unsupported, and does not report success.',
    },
  },
} as const satisfies CaseSuite
