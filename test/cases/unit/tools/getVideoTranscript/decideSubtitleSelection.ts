import type { CaseSuite } from '#test/cases/types'

/** Check language and kind priorities against classified metadata without external services. */
export const decideSubtitleSelectionSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/decideSubtitleSelection.test.ts',
  cases: {
    emptyDefault: {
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
      title: 'stops when a manual tag may change the decision',
      condition:
        'Manual subtitles include confirmed and unresolved tags, and automatic subtitles also exist.',
      expectedResult:
        'Reports the unresolved manual group even if one confirmed tag is downloadable.',
    },
    noManualVtt: {
      id: 'unit.assessSubtitleAvailability.noManualVtt',
      title: 'skips a manual candidate without a WebVTT URL',
      condition: 'A manual subtitle has only an SRT format and the automatic group offers WebVTT.',
      expectedResult: 'Selects the automatic candidate with WebVTT.',
    },
    recording: {
      id: 'unit.assessSubtitleAvailability.recording',
      title: 'returns confirmed automatic subtitles on a recording being processed',
      condition: 'The manual list is empty and the automatic list contains a confirmed candidate.',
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
    missingWebVtt: {
      id: 'unit.selectSubtitleCandidate.missingWebVtt',
      title: 'excludes an unavailable audio match before ranking the remaining tracks',
      condition: 'English audio matches a manual SRT track. Japanese manual WebVTT is available.',
      expectedResult:
        'Only Japanese reaches the comparator, which selects the original Japanese track.',
    },
    preferredGroup: {
      id: 'unit.selectSubtitleCandidate.preferredGroup',
      title: 'selects within the group supplied by the preference decision',
      condition:
        'The video has a manual subtitle in another language and an automatic subtitle matching the audio.',
      expectedResult: 'Selects the manual subtitle from the preferred group.',
    },
    priority: {
      id: 'unit.decideSubtitleSelection.priority',
      title: 'finds the first downloadable priority',
      condition: 'There are Japanese uploader and English automatic tracks.',
      expectedResult:
        'Leaves only the winning priority in source order without requesting an audio lookup.',
      patterns: {
        requested: {
          label: 'language first',
          condition: 'English precedes Japanese.',
          expectedResult: 'Keeps English automatic captions.',
        },
        manual: {
          label: 'language and kind',
          condition: 'English precedes Japanese but only uploader captions are allowed.',
          expectedResult: 'Keeps the Japanese uploader track.',
        },
        automatic: {
          label: 'kind only',
          condition: 'Only automatic captions are allowed.',
          expectedResult: 'Keeps English automatic captions.',
        },
        defaults: {
          label: 'no preferences',
          condition: 'No preference is specified.',
          expectedResult: 'Keeps the Japanese uploader track.',
        },
        both: {
          label: 'both kinds in English',
          condition: 'An English uploader track is also present.',
          expectedResult: 'Prefers the English uploader track.',
        },
        unavailable: {
          label: 'unavailable uploader track',
          condition: 'The only uploader track has no supported format.',
          expectedResult: 'Keeps English automatic captions.',
        },
        fallback: {
          label: 'unsupported first preference',
          condition: 'Only the second preference has a downloadable track.',
          expectedResult: 'Keeps the downloadable track of the second preference.',
        },
      },
    },
    incomplete: {
      id: 'unit.decideSubtitleSelection.incomplete',
      title: 'stops only if the missing information can affect the result',
      condition: 'A required group or a potential alternative is incomplete.',
      expectedResult: 'Stops at the first problem that can affect the choice or the full list.',
      patterns: {
        higher: {
          label: 'higher priority language',
          condition:
            'The later language has an uploader track but the earlier language may have an automatic track.',
          expectedResult: 'Reports the missing automatic dictionary.',
        },
        manual: {
          label: 'unknown uploader tag',
          condition: 'An English automatic track is known but an uploader tag is unresolved.',
          expectedResult: 'Reports unresolved uploader tags.',
        },
        same: {
          label: 'tie at the first priority',
          condition: 'A matching uploader track coexists with an unresolved uploader tag.',
          expectedResult: 'Reports unresolved uploader tags.',
        },
        noMatch: {
          label: 'excluded kind needed for the full list',
          condition: 'No uploader track matches and the automatic list has a gap.',
          expectedResult: 'Reports the gap before offering alternatives.',
        },
        first: {
          label: 'required kind first',
          condition:
            'Only automatic captions are requested and that dictionary is missing while the uploader group is unresolved.',
          expectedResult: 'Reports the missing automatic dictionary.',
        },
        unknown: {
          label: 'unidentified warning',
          condition: 'A warning cannot be assigned to either group.',
          expectedResult: 'Stops even with a confirmed candidate.',
        },
      },
    },
    sufficient: {
      id: 'unit.decideSubtitleSelection.sufficient',
      title: 'continues past an irrelevant gap',
      condition: 'A winning priority is already known.',
      expectedResult: 'Returns just its downloadable tracks without requiring the other group.',
      patterns: {
        lower: {
          label: 'lower priority',
          condition: 'An English uploader track wins despite a missing automatic dictionary.',
        },
        outside: {
          label: 'other kind excluded',
          condition: 'Automatic captions are requested and only the uploader list has a warning.',
        },
      },
    },
    noMatch: {
      id: 'unit.decideSubtitleSelection.noMatch',
      title: 'keeps complete groups when nothing matches',
      condition: 'All information is available and at least one subtitle exists.',
      expectedResult:
        'Preserves the full inventory for the alternatives, including unavailable tracks.',
      patterns: {
        kind: {
          label: 'kind excluded',
          condition: 'The requested kind excludes the only matching language.',
        },
        unavailable: {
          label: 'unavailable language',
          condition: 'The only track matching the requested language cannot be downloaded.',
        },
        all: {
          label: 'nothing downloadable',
          condition: 'All tracks have unsupported formats.',
        },
        unknown: {
          label: 'unknown language',
          condition: 'The sole track has no language but English is requested.',
        },
        region: {
          label: 'region required',
          condition: 'Only American English is available for a British English preference.',
        },
      },
    },
    empty: {
      id: 'unit.decideSubtitleSelection.empty',
      title: 'keeps an empty result distinct from a preference mismatch',
      condition: 'Both kinds are present and empty.',
      expectedResult:
        'Reports no subtitles on a normal video and processing on a post-live recording.',
      patterns: {
        normal: {
          label: 'normal',
          condition: 'A regular video has no tracks.',
        },
        processing: {
          label: 'recording',
          condition: 'A recent broadcast has no tracks.',
        },
      },
    },
    ties: {
      id: 'unit.decideSubtitleSelection.ties',
      title: 'uses source tags to break ties after canonical language order',
      condition:
        'A broad English preference matches multiple regions and source tags. The known audio would favor another track.',
      expectedResult:
        'Leaves source order intact and disables audio ranking so the earliest British tag wins.',
    },
    audio: {
      id: 'unit.decideSubtitleSelection.audio',
      title: 'requests the default audio language only when it can change the result',
      condition: 'An unrestricted language search examines the preferred kind.',
      expectedResult:
        'Uses the known audio state or requests it only for multiple distinct known downloadable languages.',
      patterns: {
        unread: {
          label: 'not queried',
          condition: 'Two regional variants are known and the audio language has not been queried.',
          expectedResult: 'Requests an audio lookup for this group.',
        },
        absent: {
          label: 'known absence',
          condition: 'Two variants remain but an earlier lookup found no audio language.',
          expectedResult: 'Ranks the variants equally.',
        },
        known: {
          label: 'known language',
          condition: 'Two variants remain and the audio language is known.',
          expectedResult: 'Reuses that language to choose the matching track.',
        },
        unknown: {
          label: 'unknown language only',
          condition: 'One track has an unknown language and there are no known ones.',
          expectedResult: 'Keeps the unknown track without a lookup.',
        },
        mixed: {
          label: 'known and unknown',
          condition: 'One known language and one unknown track remain.',
          expectedResult: 'Keeps both without a lookup and selects the known language.',
        },
        duplicate: {
          label: 'same known language',
          condition: 'Two tags refer to the same normalized language.',
          expectedResult: 'Skips the lookup.',
        },
        unavailable: {
          label: 'second language unavailable',
          condition: 'The second language cannot be downloaded.',
          expectedResult: 'Ranks only the first language without a lookup.',
        },
      },
    },
    cancel: {
      id: 'unit.decideSubtitleSelection.cancel',
      title: 'propagates cancellation during selection',
      condition: 'The deadline check interrupts scanning a candidate group.',
      expectedResult: 'Propagates the original reason before returning any candidates.',
    },
  },
} as const satisfies CaseSuite
