import type { CaseSuite } from '#test/cases/types'

/** Cover WebVTT conversion and distinguish partial errors from structural failures. */
export const convertWebVttSuite = {
  testFile: 'test/unit/ytDlp/transcript/convertWebVtt.test.ts',
  cases: {
    empty: {
      title: 'returns a successful result for recognized documents without cues',
      condition: 'The input has a valid WebVTT header and no subtitle cues.',
      expectedResult: 'Returns a successful result with an empty array.',
      patterns: {
        header: {
          label: 'header only',
          condition: 'Only the signature and empty lines are present.',
        },
        metadata: {
          label: 'header metadata',
          condition: 'The header contains Kind and Language lines.',
        },
        blocks: {
          label: 'non-subtitle blocks',
          condition: 'Only NOTE, STYLE, and REGION blocks follow the header.',
        },
      },
      id: 'unit.convertWebVtt.empty',
    },
    cancelBeforeParsing: {
      title: 'stops before starting the parser when the request is already cancelled',
      condition: 'The deadline check throws before conversion starts.',
      expectedResult: 'Propagates the same reason without calling the cue parser.',
      id: 'unit.convertWebVtt.cancelBeforeParsing',
    },
    cancelAfterReading: {
      title: 'checks for cancellation before using the result of reading a cue',
      condition: 'The request is cancelled while the parser reads its next result.',
      expectedResult:
        'Propagates the same reason without formatting text or returning a parser failure.',
      patterns: {
        valid: { label: 'valid cue', condition: 'The parser reads a valid cue.' },
        invalid: {
          label: 'structure failure',
          condition: 'The parser finds an invalid signature.',
        },
      },
      id: 'unit.convertWebVtt.cancelAfterReading',
    },
    cancelAfterFormatting: {
      title: 'stops before asking the parser for another cue after formatting the first',
      condition: 'The request is cancelled while the first of two cue bodies is being formatted.',
      expectedResult: 'Propagates the same reason without resuming the parser for the next cue.',
      id: 'unit.convertWebVtt.cancelAfterFormatting',
    },
    cancelAtEnd: {
      title: 'checks for cancellation after the parser reaches the end of the document',
      condition: 'The request is cancelled while the parser finishes the document.',
      expectedResult: 'Propagates the same reason before returning a successful result.',
      patterns: {
        empty: { label: 'no cues', condition: 'The document contains a comment and no cues.' },
        trailingComment: { label: 'after a cue', condition: 'A comment follows the last cue.' },
      },
      id: 'unit.convertWebVtt.cancelAtEnd',
    },
    composed: {
      title: 'combines real cue parsing and text formatting',
      condition:
        'A fixed WebVTT example contains a cue identifier, settings, a voice, ruby, decoration, timing markup, escaped text, and a line break.',
      expectedResult:
        'Returns a successful result containing one segment with seconds and the complete formatted text, without an error key.',
      id: 'unit.convertWebVtt.composed',
    },
    middleTimingError: {
      title: 'keeps a damaged middle cue between its valid neighbors',
      condition:
        'The middle cue has an invalid start time, and no blank line separates it from the last cue.',
      expectedResult:
        'Returns a successful result with all three cues in order, the readable end and text, and both repeated lines.',
      id: 'unit.convertWebVtt.middleTimingError',
    },
    partialTimes: {
      title: 'preserves readable fields when timing values are invalid',
      condition: 'An identifiable cue has invalid timing values and valid formatted text.',
      expectedResult:
        'Uses null only for unreadable times, keeps the readable time and text, and reports the timing reasons.',
      patterns: {
        start: {
          label: 'invalid start',
          condition: 'Only the start timestamp is invalid.',
        },
        end: {
          label: 'invalid end',
          condition: 'Only the end timestamp is invalid.',
        },
        both: {
          label: 'invalid start and end',
          condition: 'Both timestamps are invalid.',
        },
      },
      id: 'unit.convertWebVtt.partialTimes',
    },
    invalidRange: {
      title: 'reports invalid ranges even when both times are readable',
      condition: 'The cue end is not later than its start.',
      expectedResult: 'Preserves both numeric times and the text, with a range error.',
      patterns: {
        equal: {
          label: 'equal endpoints',
          condition: 'Start and end times are equal.',
        },
        reverse: {
          label: 'reversed range',
          condition: 'The end precedes the start.',
        },
      },
      id: 'unit.convertWebVtt.invalidRange',
    },
    allErrors: {
      title: 'returns identifiable cues even when every cue has timing errors',
      condition: 'Two cues have invalid timing fields but readable text.',
      expectedResult:
        'Returns a successful result with both partial segments in the original order.',
      id: 'unit.convertWebVtt.allErrors',
    },
    emptyText: {
      title: 'preserves an empty successfully converted body',
      condition: 'An identifiable cue has valid times and no visible text.',
      expectedResult: 'Returns an empty string with no error key.',
      patterns: {
        empty: {
          label: 'empty raw body',
          condition: 'The timing line is followed by an empty line.',
        },
        markup: {
          label: 'empty markup',
          condition: 'The body contains only empty display markup.',
        },
      },
      id: 'unit.convertWebVtt.emptyText',
    },
    repeatedOrder: {
      title: 'preserves repeated captions and the original cue order',
      condition:
        'Two cues repeat the same text and appear in a different order from their start times.',
      expectedResult:
        'Returns both segments in file order without sorting or removing repeated text.',
      id: 'unit.convertWebVtt.repeatedOrder',
    },
    structureFailure: {
      title: 'returns a document failure for invalid WebVTT structure',
      condition: 'The WebVTT structure cannot be identified.',
      expectedResult:
        'Returns error 3114 with empty parameters and no data, including when earlier cues were valid.',
      patterns: {
        signature: {
          label: 'invalid signature',
          condition: 'The signature is missing.',
        },
        firstBlock: {
          label: 'unknown first block',
          condition: 'An unknown body block appears before any cue.',
        },
        laterBlock: {
          label: 'unknown later block',
          condition: 'An unknown body block follows an otherwise valid cue.',
        },
      },
      id: 'unit.convertWebVtt.structureFailure',
    },
    parserFailure: {
      title: 'forwards the same failure result supplied by the cue parser',
      condition: 'The parser yields a known failure result for an unrecognized block.',
      expectedResult: 'Returns that exact result object.',
      id: 'unit.convertWebVtt.parserFailure',
    },
    bodyFailure: {
      title: 'propagates an unexpected formatter exception and stops converting cues',
      condition: 'The formatter throws a TypeError on the middle of three cues.',
      expectedResult:
        'Throws the same exception, skips the last cue, and can convert a subsequent document.',
      id: 'unit.convertWebVtt.bodyFailure',
    },
    combinedFailure: {
      title: 'propagates an unexpected formatter exception when a cue also has an invalid time',
      condition: 'A cue has an unreadable start time and its text formatter throws a TypeError.',
      expectedResult: 'Throws the same formatter exception when converting this cue.',
      id: 'unit.convertWebVtt.combinedFailure',
    },
    multipleSeparators: {
      title: 'retains parser diagnostics when values and text are readable',
      condition: 'A timing line has valid first timestamps and an extra separator.',
      expectedResult:
        'Preserves the first times and converted text and reports the separator error.',
      id: 'unit.convertWebVtt.multipleSeparators',
    },
  },
} as const satisfies CaseSuite
