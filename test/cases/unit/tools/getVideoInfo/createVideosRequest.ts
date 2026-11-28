import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createVideosRequestSuite = {
  testFile: 'test/unit/tools/getVideoInfo/createVideosRequest.test.ts',
  cases: {
    inclusionFlags: {
      id: 'unit.createVideosRequest.inclusionFlags',
      title: 'aggregates description and tag requirements independently',
      condition: 'Two inputs have resolved description limits and tag settings.',
      expectedResult:
        'Keeps the supplied video IDs and includes each optional field only when at least one input needs it.',
      patterns: {
        neither: {
          label: 'neither optional field',
          condition: 'Both inputs disable descriptions and tags.',
          expectedResult: 'Sets both inclusion flags to false.',
        },
        descriptionOnly: {
          label: 'full description only',
          condition: 'Only the second input requests a full description and neither needs tags.',
          expectedResult: 'Enables descriptions and disables tags.',
        },
        tagsOnly: {
          label: 'tags only',
          condition: 'Only the second input needs tags and neither needs a description.',
          expectedResult: 'Disables descriptions and enables tags.',
        },
        differentVideos: {
          label: 'different inputs need different fields',
          condition: 'The first input requests a limited description and the second requests tags.',
          expectedResult: 'Enables both inclusion flags.',
        },
      },
    },
    language: {
      id: 'unit.createVideosRequest.language',
      title: 'adds the language key only when a language is supplied',
      condition:
        'The requested language is either absent or a valid language tag with mixed casing.',
      expectedResult:
        'Omits the language key when absent and otherwise preserves the exact supplied string.',
      patterns: {
        omitted: {
          label: 'language omitted',
          condition: 'The language argument is undefined.',
        },
        supplied: {
          label: 'language supplied',
          condition: 'The language argument is EN-us.',
        },
      },
    },
    copiesVideoIds: {
      id: 'unit.createVideosRequest.copiesVideoIds',
      title: 'copies the readonly ID array without reordering or changing inputs',
      condition: 'Two video IDs and their resolved options are supplied in frozen arrays.',
      expectedResult:
        'Returns a distinct ID array in the original order and leaves both input arrays unchanged.',
    },
    duplicateVideoOptions: {
      id: 'unit.createVideosRequest.duplicateVideoOptions',
      title: 'combines different options for repeated inputs of the same video',
      condition:
        'One unique video ID corresponds to two resolved input entries with opposite optional field requirements.',
      expectedResult:
        'Returns one ID with both inclusion flags enabled, preserving both individual options despite different array lengths.',
    },
    emptyInput: {
      id: 'unit.createVideosRequest.emptyInput',
      title: 'builds an empty request without performing fetch validation',
      condition: 'Both the ID array and resolved options array are empty.',
      expectedResult: 'Returns an empty ID array and two false inclusion flags without throwing.',
    },
  },
} as const satisfies CaseSuite
