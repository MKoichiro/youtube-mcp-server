import type { CaseSuite } from '#test/cases/types'

/** Check each required kind and distinguish missing information from empty lists. */
export const checkSubtitleListSuite = {
  testFile: 'test/unit/tools/videoSubtitles/checkSubtitleList.test.ts',
  cases: {
    order: {
      id: 'unit.checkSubtitleList.order',
      title: 'reports the first problem in the required group',
      condition: 'The selected kind has at least one problem.',
      expectedResult: 'Stops on the highest priority problem for that kind.',
      patterns: {
        missing: {
          label: 'dictionary omitted',
          condition: 'The dictionary is absent and a final warning also affects it.',
          expectedResult: 'Reports the missing dictionary.',
        },
        warning: {
          label: 'warning and unresolved tag',
          condition: 'The group has an unclassified tag and a final warning.',
          expectedResult: 'Reports incomplete information.',
        },
        unresolved: {
          label: 'candidate and unresolved tag',
          condition: 'One tag is classified and another may change the result.',
          expectedResult: 'Reports unresolved tags.',
        },
        unknown: {
          label: 'unknown affected kind',
          condition: 'The final warning does not identify which kind is incomplete.',
          expectedResult: 'Rejects either group.',
        },
        both: {
          label: 'both kinds',
          condition: 'The final warning names both kinds.',
          expectedResult: 'Rejects either group.',
        },
      },
    },
    manualFirst: {
      id: 'unit.checkSubtitleList.manualFirst',
      title: 'checks the manual group before the automatic group for a full list',
      condition: 'The manual group has an unresolved tag and the automatic dictionary is absent.',
      expectedResult:
        'Reports the unresolved manual group first, even though the other dictionary is missing.',
    },
    empty: {
      id: 'unit.checkSubtitleList.empty',
      title: 'distinguishes a processed recording from a complete empty post-live list',
      condition: 'Both dictionaries are empty and have no final warning.',
      expectedResult: 'Reports no subtitles unless the recording is still being processed.',
      patterns: {
        normal: {
          label: 'normal video',
          condition: 'This is not a broadcast.',
        },
        archive: {
          label: 'past broadcast',
          condition: 'The recording is complete.',
        },
        processing: {
          label: 'recent broadcast',
          condition: 'The recording is still being processed.',
          expectedResult: 'Reports archive processing.',
        },
      },
    },
    unavailable: {
      id: 'unit.checkSubtitleList.unavailable',
      title: 'counts an unavailable track when checking a post-live recording',
      condition: 'Only an unsupported uploader track remains after a broadcast.',
      expectedResult: 'Retains both groups and the reason the track cannot be downloaded.',
    },
    incomplete: {
      id: 'unit.checkSubtitleList.incomplete',
      title: 'checks completeness before declaring a recording in progress',
      condition:
        'Both dictionaries are empty after a broadcast but the automatic list has a final warning.',
      expectedResult: 'Reports an incomplete list instead of an empty recording.',
    },
  },
} as const satisfies CaseSuite
