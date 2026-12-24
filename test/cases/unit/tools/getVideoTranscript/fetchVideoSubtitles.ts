import type { CaseSuite } from '#test/cases/types'

/** Cover transcript selection, stopping, cancellation and cleanup across the retrieval operation. */
export const fetchVideoSubtitlesSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/fetchVideoSubtitles.test.ts',
  cases: {
    languages: {
      id: 'unit.fetchVideoSubtitles.languages',
      title: 'uses the available default audio language to choose a manual subtitle',
      condition:
        'The preferred group contains English and Japanese and the video also has automatic subtitles.',
      expectedResult:
        'Passes the selected manual candidate and the same signal to the download, returns the text and reports both cleanup results. Records successful prepare, list and download stages in order.',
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
    classificationDeadline: {
      id: 'unit.fetchVideoSubtitles.classificationDeadline',
      title: 'checks the shared deadline during synchronous track classification',
      condition:
        'The monotonic clock reaches the request limit while reading the first format, before the timer can fire.',
      expectedResult:
        'Returns error 3118 without reading the next format, looking up audio or downloading. Preserves list cleanup.',
    },
    legacyPriority: {
      id: 'unit.fetchVideoSubtitles.legacyPriority',
      title: 'preserves the existing uploader preference when diagnostics are present',
      condition:
        'The list has one confirmed manual track, an unresolved automatic tag and a final automatic warning.',
      expectedResult:
        'Lists and classifies once, then downloads the confirmed uploader track once without an audio lookup.',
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
      title: 'returns a classified failure before language selection or download',
      condition:
        'The subtitle list resolves and the video or its subtitles cannot proceed to selection.',
      expectedResult:
        'Returns the corresponding error with only its public parameters, skips the API and download, and reports only list cleanup. Records successful prepare and list stages.',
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
          label: 'missing automatic list',
          condition: 'Only the empty list of manual subtitles is present.',
        },
        missingManual: {
          label: 'missing manual list',
          condition: 'The manual list is missing and the automatic list has a candidate.',
        },
        unresolved: {
          label: 'unresolved automatic tags',
          condition: 'The automatic list contains two tags without formats.',
        },
        unresolvedManual: {
          label: 'unresolved manual tags',
          condition:
            'The manual list contains two tags without formats and the automatic list has a candidate.',
        },
      },
    },
    webVttUnavailable: {
      id: 'unit.fetchVideoSubtitles.webVttUnavailable',
      title: 'excludes unavailable WebVTT before selecting a track',
      condition: 'A subtitle has no WebVTT format with a URL.',
      expectedResult:
        'Skips the audio lookup, downloads the remaining English track or returns 3119 if no candidate remains.',
      patterns: {
        preferredLanguage: {
          label: 'preferred language has only SRT',
          condition: 'The Japanese manual subtitle is SRT and the English one is WebVTT.',
        },
        missingUrl: {
          label: 'manual WebVTT without a URL',
          condition: 'The manual WebVTT has no URL and a downloadable automatic subtitle exists.',
        },
        automatic: {
          label: 'automatic subtitle has only SRT',
          condition: 'The only candidate is an original automatic subtitle with an SRT URL.',
        },
      },
    },
    noRetry: {
      id: 'unit.fetchVideoSubtitles.noRetry',
      title: 'stops after failure to download the selected track',
      condition: 'Japanese precedes English and downloading the Japanese track fails.',
      expectedResult: 'Returns the original 3111 failure and downloads only the Japanese tag once.',
    },
    unselectedWithoutWebVtt: {
      id: 'unit.fetchVideoSubtitles.unselectedWithoutWebVtt',
      title: 'retrieves the selected WebVTT when another candidate has only SRT',
      condition: 'The known audio language selects the English WebVTT over the Japanese SRT.',
      expectedResult:
        'Downloads the English manual subtitle, skips the language lookup and reports both closed cleanup results without warning.',
    },
    apiFailure: {
      id: 'unit.fetchVideoSubtitles.apiFailure',
      title: 'returns the original failed API result',
      condition: 'Distinct candidate languages make an audio lookup necessary, and the API fails.',
      expectedResult:
        'Returns the same failure object, skips downloading, and reports only list cleanup.',
    },
    prepareFailureResult: {
      id: 'unit.fetchVideoSubtitles.prepareFailureResult',
      title: 'returns the original preparation failure result',
      condition: 'Preparation returns error 3101 before the subtitle list starts.',
      expectedResult:
        'Returns the same failure result, skips the list, language lookup, and download, and reports no cleanup for either process. Only preparation is logged, with a failure outcome and no cleanup warnings.',
    },
    prepareFailure: {
      id: 'unit.fetchVideoSubtitles.prepareFailure',
      title: 'propagates an exception preparing the executable',
      condition: 'Preparation rejects before starting the subtitle list.',
      expectedResult: 'Rejects with the original error and reports no list or download cleanup.',
    },
    commandExit: {
      id: 'unit.fetchVideoSubtitles.commandExit',
      title: 'returns the original command failure before cleanup completes',
      condition:
        'An acquisition function returns a classified failure while its cleanup is pending.',
      expectedResult:
        'Returns the same failure object and records the command failure while cleanup is pending. Skips later stages and reports the eventual cleanup state for each command that started.',
      patterns: {
        list: {
          label: 'subtitle list',
          condition: 'The list operation returns error 3102 before the language lookup.',
        },
        download: {
          label: 'subtitle download',
          condition: 'The download operation returns error 3111 after the language lookup.',
        },
      },
    },
    commandStartFailure: {
      id: 'unit.fetchVideoSubtitles.commandStartFailure',
      title: 'records the command stage when starting it throws',
      condition: 'A subtitle command throws before returning its result and cleanup promises.',
      expectedResult:
        'Records the start and failure of that stage, propagates the same exception and has no cleanup for that command.',
      patterns: {
        list: { label: 'subtitle list', condition: 'The list operation throws synchronously.' },
        download: {
          label: 'subtitle download',
          condition: 'The download operation throws synchronously.',
        },
      },
    },
    outputLimit: {
      id: 'unit.fetchVideoSubtitles.outputLimit',
      title: 'returns the process output limit failure before cleanup completes',
      condition: 'A subtitle command exceeds its output limit while cleanup is pending.',
      expectedResult:
        'Returns error 3112 with the stage, stream, byte limit and original cause, skips subsequent stages, and reports the eventual cleanup state. Warns once with only the stage when cleanup becomes unconfirmed.',
      patterns: {
        listStdout: { label: 'list stdout', condition: 'The list exceeds its stdout limit.' },
        listStderr: { label: 'list stderr', condition: 'The list exceeds its stderr limit.' },
        downloadStdout: {
          label: 'download stdout',
          condition: 'The download exceeds its stdout limit.',
        },
        downloadStderr: {
          label: 'download stderr',
          condition: 'The download exceeds its stderr limit.',
        },
      },
    },
    abortOutputLimit: {
      id: 'unit.fetchVideoSubtitles.abortOutputLimit',
      title: 'preserves cancellation when a command exceeds its output limit',
      condition:
        'The signal is aborted as the subtitle command rejects with an output limit error.',
      expectedResult:
        'Records the interrupted command as cancelled and rejects with the original cancellation reason. Skips later stages and reports cleanup for the processes that started.',
      patterns: {
        list: { label: 'subtitle list', condition: 'The list exceeds its limit.' },
        download: { label: 'subtitle download', condition: 'The download exceeds its limit.' },
      },
    },
    listFailure: {
      id: 'unit.fetchVideoSubtitles.listFailure',
      title: 'propagates a list failure and the unconfirmed process state',
      condition:
        'The list rejects with a plain RangeError matching the output limit message and its process closure is unconfirmed.',
      expectedResult: 'Preserves the list error and cleanup state and skips lookup and download.',
    },
    downloadFailure: {
      id: 'unit.fetchVideoSubtitles.downloadFailure',
      title: 'reports the download error independently of pending cleanup',
      condition:
        'The download rejects with a plain RangeError matching the output limit message before cleanup reports an unconfirmed state with a directory.',
      expectedResult:
        'Rejects immediately and subsequently provides both cleanup results with the directory and cause.',
    },
    independentCleanupWarnings: {
      id: 'unit.fetchVideoSubtitles.independentCleanupWarnings',
      title: 'warns as each unconfirmed cleanup settles independently of retrieval',
      condition:
        'The mocked download cleanup is unconfirmed while the download result and list cleanup are pending. Retrieval then succeeds, followed by an unconfirmed list cleanup.',
      expectedResult:
        'Warns for the download before retrieval completes and later for the list. Each warning contains only its stage. Preserves both cleanup objects and emits no duplicate warnings on a second await.',
    },
    cancelledCleanupWarning: {
      id: 'unit.fetchVideoSubtitles.cancelledCleanupWarning',
      title: 'reports unconfirmed list cleanup after cancellation',
      condition:
        'The request is cancelled during the list operation, then list cleanup becomes unconfirmed.',
      expectedResult:
        'Rejects with the original cancellation reason before any warning. Returns the original list cleanup state and warns once with only the list stage.',
    },
    preAbort: {
      id: 'unit.fetchVideoSubtitles.preAbort',
      title: 'throws synchronously before starting an aborted request',
      condition: 'The signal is already aborted.',
      expectedResult:
        'Throws the cancellation reason before preparing the executable or logging any stage.',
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
        prepareFailure: {
          label: 'preparation failure',
          condition: 'The signal is aborted as preparation returns error 3101.',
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
