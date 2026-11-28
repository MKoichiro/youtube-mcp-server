import type { CaseSuite } from '#test/cases/types'

/** Describe the user guides included in the npm package. */
export const npmPackSuite = {
  testFile: 'test/integration/config/npmPack.test.ts',
  cases: {
    includesUserGuides: {
      id: 'integration.npmPack.includesUserGuides',
      title: 'includes both languages of the README and all three user guides in the npm package',
      condition: 'npm lists the package contents offline without running lifecycle scripts.',
      expectedResult:
        'The package contains the English and Japanese README files and all six guide files.',
    },
  },
} as const satisfies CaseSuite
