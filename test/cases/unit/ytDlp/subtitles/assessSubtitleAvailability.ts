import type { CaseSuite } from '#test/cases/types'

/** Resolve language candidates or a reason to stop from live status and available subtitles. */
export const assessSubtitleAvailabilitySuite = {
  testFile: 'test/unit/ytDlp/subtitles/assessSubtitleAvailability.test.ts',
  cases: {
    liveState: {
      id: 'unit.assessSubtitleAvailability.liveState',
      title: 'checks live state before returning candidates',
      condition: 'Manual subtitles are present.',
      expectedResult:
        'Returns the observed streaming status or reports that the status is unknown.',
      patterns: {
        live: {
          label: 'live',
          condition: 'Both live indicators are positive.',
        },
        flagOnly: {
          label: 'live flag alone',
          condition: 'The positive flag is the only live indicator.',
        },
        statusOnly: {
          label: 'live status alone',
          condition: 'Only the live status string is provided.',
        },
        upcoming: {
          label: 'upcoming',
          condition: 'The video has yet to start.',
        },
        conflictingLive: {
          label: 'contradictory live status',
          condition: 'The live status string conflicts with a false flag.',
        },
        conflictingArchive: {
          label: 'contradictory archive status',
          condition: 'The archive status conflicts with a true flag.',
        },
        missing: {
          label: 'missing status',
          condition: 'Only the false flag is available.',
        },
        unrecognized: {
          label: 'unknown status',
          condition: 'The value is not a recognized live status.',
        },
      },
    },
    empty: {
      id: 'unit.assessSubtitleAvailability.empty',
      title: 'distinguishes an empty recording in progress from confirmed subtitle absence',
      condition: 'Both subtitle lists have no candidates or unresolved tags.',
      expectedResult:
        'Reports no subtitles for a normal or archived video, or archive processing for a recording still being processed.',
      patterns: {
        normal: {
          label: 'normal video',
          condition: 'The video is not a live recording.',
        },
        archived: {
          label: 'archived stream',
          condition: 'The recording has completed processing.',
        },
        processing: {
          label: 'processing recording',
          condition: 'The recording is still being processed.',
        },
      },
    },
    manual: {
      id: 'unit.assessSubtitleAvailability.manual',
      title: 'returns all confirmed manual candidates in source order',
      condition:
        'Manual subtitles include confirmed and unresolved tags, and automatic subtitles also exist.',
      expectedResult:
        'Returns only the confirmed manual candidates with their available WebVTT formats.',
    },
    noManualVtt: {
      id: 'unit.assessSubtitleAvailability.noManualVtt',
      title: 'retains a manual candidate without a WebVTT URL',
      condition: 'A manual subtitle has only an SRT format and the automatic group offers WebVTT.',
      expectedResult: 'Returns the manual candidate with an empty WebVTT array.',
    },
    recording: {
      id: 'unit.assessSubtitleAvailability.recording',
      title: 'returns confirmed automatic subtitles on a recording being processed',
      condition:
        'The manual list is empty and the automatic list contains a confirmed candidate and an unresolved tag.',
      expectedResult: 'Returns the confirmed automatic candidate for language selection.',
    },
    incompleteList: {
      id: 'unit.assessSubtitleAvailability.incompleteList',
      title: 'reports an incomplete subtitle list before declaring a recording unavailable',
      condition: 'The video is a recording being processed.',
      expectedResult: 'Identifies the first missing or unresolved group in priority order.',
      patterns: {
        manualMissing: {
          label: 'missing manual list',
          condition: 'Only a confirmed automatic candidate is reported.',
        },
        manualUnresolved: {
          label: 'unresolved manual list',
          condition: 'Both manual tags are unresolved, and automatic captions are available.',
        },
        automaticMissing: {
          label: 'missing automatic list',
          condition: 'The manual list is empty and the automatic list is omitted.',
        },
        automaticUnresolved: {
          label: 'unresolved automatic list',
          condition: 'The manual list is empty and the automatic tag is unresolved.',
        },
      },
    },
  },
} as const satisfies CaseSuite
