import type { CaseSuite } from '#test/cases/types'

/** Unit cases for creating process-scoped tool dependencies. */
export const createToolDependenciesSuite = {
  testFile: 'test/unit/tools/createToolDependencies.test.ts',
  cases: {
    wiring: {
      id: 'unit.createToolDependencies.wiring',
      title: 'preserves the API client and cleanup function and defers authorization reads',
      condition:
        'A caller creates the dependencies while the credential store is locked, then requests an active channel client.',
      expectedResult:
        'The returned API client and cleanup function are the original references. Construction neither registers cleanup nor reads or locks the store. Requesting the active client reads once and returns the original store failure.',
    },
    independent: {
      id: 'unit.createToolDependencies.independent',
      title: 'creates independent transcript stores and authorization providers',
      condition:
        'Two dependency objects are created with the same client and cleanup function. A transcript is saved through the first object.',
      expectedResult:
        'Only the first store returns the saved transcript. The authorization functions are distinct and no credential record has been read.',
    },
  },
} as const satisfies CaseSuite
