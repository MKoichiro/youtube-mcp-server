import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const resolveVideoOptionsSuite = {
  testFile: 'test/unit/tools/getVideoInfo/resolveVideoOptions.test.ts',
  cases: {
    defaults: {
      id: 'unit.resolveVideoOptions.defaults',
      title: 'fills defaults without global settings',
      condition: 'The input has no specified local fields and global settings are omitted.',
      expectedResult: 'Returns a description limit of 500 and tags false.',
      patterns: {
        omitted: {
          label: 'omitted local settings',
          condition: 'The local settings are undefined.',
        },
        emptyObject: {
          label: 'empty local settings',
          condition: 'The local settings are an empty object.',
        },
      },
    },
    inheritsGlobal: {
      id: 'unit.resolveVideoOptions.inheritsGlobal',
      title: 'inherits global values for unspecified local fields',
      condition: 'The global description limit is 800 and tags are enabled.',
      expectedResult: 'Returns a description limit of 800 and tags true.',
      patterns: {
        omitted: {
          label: 'omitted local settings',
          condition: 'The local settings are undefined.',
        },
        emptyObject: {
          label: 'empty local settings',
          condition: 'The local settings are an empty object.',
        },
      },
    },
    localOverrides: {
      id: 'unit.resolveVideoOptions.localOverrides',
      title: 'preserves explicit local values ahead of global values',
      condition:
        'The local description limit and tags false override a global limit of 1000 and tags true.',
      expectedResult:
        'Returns the explicit local description limit and tags false without increasing the limit.',
      patterns: {
        omittedDescription: {
          label: 'description disabled',
          condition: 'The local description limit is zero.',
        },
        fullDescription: {
          label: 'full description',
          condition: 'The local description limit is minus one.',
        },
        smallerLimit: {
          label: 'smaller local limit',
          condition: 'The local description limit is 100.',
        },
      },
    },
    independentFields: {
      id: 'unit.resolveVideoOptions.independentFields',
      title: 'resolves each field independently',
      condition: 'One local field is specified and the other field is inherited.',
      expectedResult: 'Keeps the explicit local field and inherits the omitted field.',
      patterns: {
        localDescription: {
          label: 'local description limit',
          condition: 'Only the local description limit is zero under global tags true.',
        },
        localTags: {
          label: 'local tags',
          condition: 'Only local tags false is set under a global full description.',
        },
      },
    },
    preservesInputs: {
      id: 'unit.resolveVideoOptions.preservesInputs',
      title: 'creates independent results without changing frozen inputs',
      condition: 'The frozen local and global settings are resolved twice.',
      expectedResult:
        'Preserves both inputs and returns a new resolved object for each call without language.',
    },
  },
} as const satisfies CaseSuite
