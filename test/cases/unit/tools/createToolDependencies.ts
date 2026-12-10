import type { CaseSuite } from '#test/cases/types'

/** Unit cases for creating process-scoped tool dependencies. */
export const createToolDependenciesSuite = {
  testFile: 'test/unit/tools/createToolDependencies.test.ts',
  cases: {
    wiring: {
      id: 'unit.createToolDependencies.wiring',
      title:
        'preserves the API client, video analysis, and cleanup function and defers authorization reads',
      condition:
        'A caller creates the dependencies with a video analysis while the credential store is locked, then requests an active channel client.',
      expectedResult:
        'The returned API client, video analysis, and cleanup function are the original references. Construction does not call the analyzer, register cleanup, or read or lock the store. Requesting the active client reads once and returns the original store failure.',
    },
    independent: {
      id: 'unit.createToolDependencies.independent',
      title: 'creates independent transcript stores and authorization providers',
      condition:
        'Two dependency objects are created with the same client, no video analysis, and the same cleanup function. A transcript is saved through the first object.',
      expectedResult:
        'Both objects keep the video analysis as null. Only the first store returns the saved transcript. The authorization functions are distinct and no credential record has been read.',
    },
  },
} as const satisfies CaseSuite
