import type { CaseSuite } from '#test/cases/types'

/** Verify a single listing, independent completeness information, and cleanup lifetime. */
export const fetchSubtitleInventorySuite = {
  testFile: 'test/unit/tools/videoSubtitles/fetchSubtitleInventory.test.ts',
  cases: {
    inventory: {
      id: 'unit.fetchSubtitleInventory.inventory',
      title: 'collects both groups with one preparation and one list command',
      condition:
        'The listing contains an uploader track, two equivalent original automatic tags and a translation.',
      expectedResult:
        'Retains the prepared path, validated information and both groups without a second listing, audio lookup or download.',
    },
    incomplete: {
      id: 'unit.fetchSubtitleInventory.incomplete',
      title: 'preserves missing dictionaries, final warnings and unresolved tags independently',
      condition: 'The command succeeds for a recording still being processed.',
      expectedResult:
        'Returns the observed gaps and both group keys without declaring the recording unavailable.',
      patterns: {
        manual: {
          label: 'missing manual list',
          condition:
            'The manual list is omitted, an automatic tag is unresolved and the warning identifies automatic captions.',
        },
        automatic: {
          label: 'missing automatic list',
          condition:
            'The automatic list is omitted, a manual tag is unresolved and the warning identifies manual subtitles.',
        },
        unknown: {
          label: 'unspecified gap',
          condition: 'The dictionaries are empty and the warning has no known details.',
        },
        both: {
          label: 'both kinds',
          condition: 'Both dictionaries are empty and the warning identifies both kinds.',
        },
        empty: { label: 'no gaps', condition: 'The dictionaries are empty with no warning.' },
      },
    },
    preparation: {
      id: 'unit.fetchSubtitleInventory.preparation',
      title: 'does not wait for a list command after preparation fails',
      condition: 'Binary preparation returns a classified failure.',
      expectedResult:
        'Returns the preparation failure unchanged. No command starts and cleanup resolves to undefined.',
    },
    stop: {
      id: 'unit.fetchSubtitleInventory.stop',
      title: 'stops before classification when listing or stream validation fails',
      condition: 'The list command starts.',
      expectedResult:
        'Returns the corresponding error before classification, with closure tracked separately.',
      patterns: {
        exit: {
          label: 'unsuccessful exit',
          condition: 'A nonzero exit accompanies invalid output and a gap warning.',
          expectedResult: 'Returns error 3102.',
        },
        wrongId: {
          label: 'different video',
          condition: 'Valid JSON identifies another video.',
          expectedResult: 'Returns error 3103.',
        },
        conflict: {
          label: 'conflicting flags',
          condition: 'A normal video also reports a live flag.',
          expectedResult: 'Returns error 3104.',
        },
        upcoming: {
          label: 'upcoming',
          condition: 'The broadcast has not started.',
          expectedResult: 'Returns error 3105 for an upcoming stream.',
        },
        live: {
          label: 'live',
          condition: 'A stream is live.',
          expectedResult: 'Returns error 3105 for a live stream.',
        },
      },
    },
    overflow: {
      id: 'unit.fetchSubtitleInventory.overflow',
      title: 'reports output overflow before delayed command cleanup',
      condition: 'The command exceeds its diagnostic limit and later reports unconfirmed closure.',
      expectedResult:
        'Returns error 3112 immediately. Cleanup preserves the delayed state and logs only the stage, once.',
    },
    cancellation: {
      id: 'unit.fetchSubtitleInventory.cancellation',
      title: 'keeps the cancellation reason and tracks cleanup after listing starts',
      condition: 'The client cancels the request while the list command is running.',
      expectedResult:
        'Rejects with the original reason, stops before classification and preserves the list cleanup.',
    },
  },
} as const satisfies CaseSuite
