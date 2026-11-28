import type { CaseSuite } from '#test/cases/types'

/** npm が配布対象に含める利用者向けガイドの説明定義． */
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
