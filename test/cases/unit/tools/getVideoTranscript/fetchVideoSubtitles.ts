import type { CaseSuite } from '#test/cases/types'

/** 字幕取得全体の選択・停止・中止・後始末の検証条件． */
export const fetchVideoSubtitlesSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/fetchVideoSubtitles.test.ts',
  cases: {
    languages: {
      id: 'unit.fetchVideoSubtitles.languages',
      title: 'uses the available default audio language to choose a manual subtitle',
      condition:
        'The preferred group contains English and Japanese and the video also has automatic subtitles.',
      expectedResult:
        'Passes the selected manual candidate and the same signal to the download, returns the text and reports both cleanup results.',
      patterns: {
        fetch: {
          label: 'look up the language',
          condition: 'The caller has no audio language and the API returns Japanese.',
        },
        unavailable: {
          label: 'language unavailable',
          condition: 'The caller has no audio language and the API returns null.',
        },
        known: {
          label: 'reuse the audio language',
          condition: 'The caller supplies a Japanese regional language tag.',
        },
        knownAbsent: {
          label: 'reuse a known absence',
          condition: 'The caller supplies null after an earlier check.',
        },
      },
    },
    normalization: {
      id: 'unit.fetchVideoSubtitles.normalization',
      title: 'skips the audio lookup when it cannot affect selection',
      condition:
        'The manual candidates have at most one distinct known language after normalization.',
      expectedResult: 'Skips the API and returns the selected language in canonical form or null.',
      patterns: {
        equivalent: {
          label: 'equivalent tags',
          condition:
            'The same language occurs with different capitalization alongside an invalid code.',
        },
        sameTag: {
          label: 'equivalent formats under one tag',
          condition: 'The SRT and WebVTT under the same manual tag use EN-us and en-US.',
        },
        unknown: {
          label: 'unknown languages',
          condition: 'One candidate has no language and the other has an invalid code.',
        },
      },
    },
    automatic: {
      id: 'unit.fetchVideoSubtitles.automatic',
      title: 'uses the API to select among regional variants of automatic subtitles',
      condition:
        'There are no manual subtitles and the automatic candidates have distinct regional variants of English.',
      expectedResult:
        'Looks up the default audio language and downloads the matching automatic candidate.',
    },
    stop: {
      id: 'unit.fetchVideoSubtitles.stop',
      title: 'returns the eligibility result before language selection or download',
      condition:
        'The subtitle list resolves and the video or its subtitles cannot proceed to selection.',
      expectedResult:
        'Returns the status and any relevant category or ordered tags, skips the API and download, and reports only list cleanup.',
      patterns: {
        live: { label: 'live stream', condition: 'The video is running live.' },
        upcoming: { label: 'scheduled stream', condition: 'The stream has not started.' },
        unknown: {
          label: 'unknown live state',
          condition: 'The live status contradicts the live flag.',
        },
        archive: {
          label: 'archive in progress',
          condition: 'The recording is still being processed and both subtitle lists are empty.',
        },
        empty: {
          label: 'no subtitles',
          condition: 'The video is not live and both lists are empty.',
        },
        missing: {
          label: 'missing list',
          condition: 'Only the empty list of manual subtitles is present.',
        },
        unresolved: {
          label: 'unresolved tags',
          condition: 'The automatic list contains two tags without formats.',
        },
      },
    },
    apiFailure: {
      id: 'unit.fetchVideoSubtitles.apiFailure',
      title: 'returns the original failed API result',
      condition: 'Distinct candidate languages make an audio lookup necessary, and the API fails.',
      expectedResult:
        'Returns the same failure object, skips downloading, and reports only list cleanup.',
    },
    prepareFailure: {
      id: 'unit.fetchVideoSubtitles.prepareFailure',
      title: 'propagates a failure preparing the executable',
      condition: 'Preparation rejects before starting the subtitle list.',
      expectedResult: 'Rejects with the original error and reports no list or download cleanup.',
    },
    listFailure: {
      id: 'unit.fetchVideoSubtitles.listFailure',
      title: 'propagates a list failure and the unconfirmed process state',
      condition: 'The list rejects and its process closure is unconfirmed.',
      expectedResult: 'Preserves the list error and cleanup state and skips lookup and download.',
    },
    downloadFailure: {
      id: 'unit.fetchVideoSubtitles.downloadFailure',
      title: 'reports the download error independently of pending cleanup',
      condition:
        'The download fails before its cleanup returns an unconfirmed state with a directory.',
      expectedResult:
        'Rejects immediately and subsequently provides both cleanup results with the directory and cause.',
    },
    preAbort: {
      id: 'unit.fetchVideoSubtitles.preAbort',
      title: 'throws synchronously before starting an aborted request',
      condition: 'The signal is already aborted.',
      expectedResult: 'Throws the cancellation reason and skips executable preparation.',
    },
    abort: {
      id: 'unit.fetchVideoSubtitles.abort',
      title: 'preserves cancellation at each acquisition stage',
      condition: 'The signal is aborted before a running stage delivers its result.',
      expectedResult:
        'Rejects with the request reason, skips later stages, and reports cleanup only for processes that started.',
      patterns: {
        prepare: {
          label: 'preparation',
          condition: 'The signal is aborted as preparation returns the executable.',
        },
        list: {
          label: 'subtitle list',
          condition: 'The signal is aborted as the list operation returns video information.',
        },
        lookup: {
          label: 'audio lookup',
          condition: 'The signal is aborted as the language API returns a failure.',
        },
        download: {
          label: 'subtitle download',
          condition: 'The signal is aborted as the download returns the subtitle text.',
        },
      },
    },
  },
} as const satisfies CaseSuite
