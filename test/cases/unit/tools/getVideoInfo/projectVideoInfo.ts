import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const projectVideoInfoSuite = {
  testFile: 'test/unit/tools/getVideoInfo/projectVideoInfo.test.ts',
  cases: {
    descriptionLimit: {
      id: 'unit.projectVideoInfo.descriptionLimit',
      title: 'applies the description limit and reports whether the text was shortened',
      condition: 'A five-character description is projected with a non-zero limit.',
      expectedResult:
        'Returns the limited description, the truncation flag, and every common field unchanged.',
      patterns: {
        truncated: {
          label: 'a smaller limit',
          condition: 'The limit is three.',
          expectedResult: 'Returns the first three characters and truncated true.',
        },
        exactLength: {
          label: 'a limit equal to the length',
          condition: 'The limit is five.',
          expectedResult: 'Returns the full description and truncated false.',
        },
        largerLimit: {
          label: 'a larger limit',
          condition: 'The limit is 500.',
          expectedResult: 'Returns the full description and truncated false.',
        },
        fullDescription: {
          label: 'the full description',
          condition: 'The limit is minus one.',
          expectedResult: 'Returns the full description and truncated false.',
        },
      },
    },
    missingOrEmptyDescription: {
      id: 'unit.projectVideoInfo.missingOrEmptyDescription',
      title: 'keeps missing and empty descriptions without reporting truncation',
      condition: 'The description is null or empty and the limit is not zero.',
      expectedResult: 'Returns the same description value and truncated false.',
      patterns: {
        nullWithLimit: {
          label: 'null with a limit',
          condition: 'The description is null and the limit is three.',
        },
        nullWithFull: {
          label: 'null with the full description',
          condition: 'The description is null and the limit is minus one.',
        },
        emptyWithLimit: {
          label: 'empty with a limit',
          condition: 'The description is empty and the limit is three.',
        },
        emptyWithFull: {
          label: 'empty with the full description',
          condition: 'The description is empty and the limit is minus one.',
        },
      },
    },
    omittedDescription: {
      id: 'unit.projectVideoInfo.omittedDescription',
      title: 'omits both description keys when the limit is zero',
      condition: 'The limit is zero.',
      expectedResult: 'The result has neither description nor descriptionTruncated.',
      patterns: {
        text: {
          label: 'a description',
          condition: 'The description has text.',
        },
        null: {
          label: 'no description',
          condition: 'The description is null.',
        },
      },
    },
    tags: {
      id: 'unit.projectVideoInfo.tags',
      title: 'includes tags only when the input requested them',
      condition: 'The tags option and the available tags vary.',
      expectedResult: 'The tags key follows the option, independently of the available tags.',
      patterns: {
        omitted: {
          label: 'tags not requested',
          condition: 'The option is false and the video has tags.',
          expectedResult: 'The result has no tags key.',
        },
        included: {
          label: 'tags requested',
          condition: 'The option is true and the video has tags.',
          expectedResult: 'The result has all tags.',
        },
        empty: {
          label: 'tags requested for a video without tags',
          condition: 'The option is true and the video has no tags.',
          expectedResult: 'The result has an empty tags array.',
        },
      },
    },
    preservesInputs: {
      id: 'unit.projectVideoInfo.preservesInputs',
      title: 'does not change the frozen metadata or options',
      condition: 'Deeply frozen metadata and frozen options are projected.',
      expectedResult: 'Returns a limited result and leaves both inputs unchanged.',
    },
    independentResults: {
      id: 'unit.projectVideoInfo.independentResults',
      title: 'creates results that do not share mutable references',
      condition: 'The same metadata is projected twice and one result is mutated.',
      expectedResult:
        'The other result and the metadata keep their thumbnails, tags, statistics, and live streaming details.',
    },
    publishedResults: {
      id: 'unit.projectVideoInfo.publishedResults',
      title: 'creates results accepted by the published video schema',
      condition: 'Each description state is projected and validated by videoInfoSchema.',
      expectedResult: 'The schema accepts every result.',
      patterns: {
        truncated: {
          label: 'a truncated description',
          condition: 'The limit is three.',
        },
        full: {
          label: 'the full description',
          condition: 'The limit is minus one.',
        },
        omitted: {
          label: 'an omitted description',
          condition: 'The limit is zero.',
        },
        unavailable: {
          label: 'a missing description',
          condition: 'The description is null and the limit is three.',
        },
      },
    },
    invalidDescriptionPair: {
      id: 'unit.projectVideoInfo.invalidDescriptionPair',
      title: 'rejects inconsistent description fields in the published video schema',
      condition: 'A video result has an inconsistent description and truncation flag.',
      expectedResult: 'The schema reports one issue at descriptionTruncated.',
      patterns: {
        descriptionOnly: {
          label: 'a description without the flag',
          condition: 'The result has a description and no truncation flag.',
        },
        flagOnly: {
          label: 'the flag without a description',
          condition: 'The result has a truncation flag and no description.',
        },
        truncatedNull: {
          label: 'a truncated null description',
          condition: 'The description is null and the truncation flag is true.',
        },
      },
    },
  },
} as const satisfies CaseSuite
