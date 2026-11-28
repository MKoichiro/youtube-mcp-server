import type { CaseSuite } from '#test/cases/types'

/** Cover WebVTT separators, timestamps, raw text and structural failure boundaries. */
export const parseWebVttCuesSuite = {
  testFile: 'test/unit/ytDlp/transcript/parseWebVttCues.test.ts',
  cases: {
    normal: {
      title: 'reads cues in file order with independent times and unchanged text',
      condition: 'Two timed cues include an optional identifier and display settings.',
      expectedResult:
        'Yields both cues as success results in order with seconds, raw text, and no timing errors.',
      id: 'unit.parseWebVttCues.normal',
    },
    headerMetadata: {
      title: 'ignores header metadata without interpreting it as subtitle text',
      condition: 'Header lines contain known metadata and an unknown free-form line.',
      expectedResult: 'Returns the following cue without including header lines.',
      id: 'unit.parseWebVttCues.headerMetadata',
    },
    signatureVariants: {
      title: 'accepts supported signature forms',
      condition: 'The document contains a valid timed cue.',
      expectedResult: 'Parses the cue normally.',
      patterns: {
        bom: {
          label: 'byte order mark',
          condition: 'The signature begins with a byte order mark.',
        },
        space: {
          label: 'signature comment',
          condition: 'A space separates WEBVTT from an inline comment.',
        },
        tab: {
          label: 'tab comment',
          condition: 'A tab separates WEBVTT from an inline comment.',
        },
      },
      id: 'unit.parseWebVttCues.signatureVariants',
    },
    invalidSignature: {
      title: 'yields a failure for a missing or malformed signature',
      condition: 'The document does not have a valid WebVTT signature.',
      expectedResult: 'Yields error 3114 without a cause and ends iteration.',
      patterns: {
        empty: {
          label: 'empty input',
          condition: 'The input is empty.',
        },
        lowercase: {
          label: 'lowercase signature',
          condition: 'The signature uses lowercase letters.',
        },
        leadingSpace: {
          label: 'leading space',
          condition: 'A space occurs before WEBVTT.',
        },
        suffix: {
          label: 'joined suffix',
          condition: 'A letter immediately follows WEBVTT.',
        },
        formFeed: {
          label: 'form feed separator',
          condition: 'A form feed follows WEBVTT.',
        },
      },
      id: 'unit.parseWebVttCues.invalidSignature',
    },
    emptyDocument: {
      title: 'returns no cues for an empty recognized document',
      condition: 'The document has a valid signature and no cue blocks.',
      expectedResult: 'Returns an empty sequence without throwing.',
      patterns: {
        signature: {
          label: 'signature only',
          condition: 'The input ends after WEBVTT.',
        },
        newline: {
          label: 'header line ending',
          condition: 'The signature is followed by one newline.',
        },
        blankLines: {
          label: 'blank lines',
          condition: 'Several empty lines follow the signature.',
        },
        metadata: {
          label: 'metadata only',
          condition: 'Header metadata is followed by end of input.',
        },
      },
      id: 'unit.parseWebVttCues.emptyDocument',
    },
    nonSubtitleOnly: {
      title: 'returns no cues for recognized non-subtitle blocks',
      condition: 'A document contains one non-subtitle block and no cues.',
      expectedResult: 'Returns an empty sequence.',
      patterns: {
        note: {
          label: 'comment',
          condition: 'A NOTE block contains explanatory text.',
        },
        style: {
          label: 'style',
          condition: 'A STYLE block contains display rules.',
        },
        region: {
          label: 'region',
          condition: 'A REGION block contains region settings.',
        },
      },
      id: 'unit.parseWebVttCues.nonSubtitleOnly',
    },
    nonSubtitleBlocks: {
      title: 'skips metadata blocks while retaining surrounding cues',
      condition: 'STYLE and REGION blocks precede cues and NOTE comments occur between cues.',
      expectedResult: 'Returns only the two cues in their original order.',
      id: 'unit.parseWebVttCues.nonSubtitleBlocks',
    },
    identifiers: {
      title: 'treats a line before timings as a cue identifier',
      condition: 'An identifier line immediately precedes a timing line.',
      expectedResult: 'Returns one cue and excludes the identifier from its raw text.',
      patterns: {
        ordinary: {
          label: 'ordinary identifier',
          condition: 'The identifier contains arbitrary text.',
        },
        notePrefix: {
          label: 'comment-like prefix',
          condition: 'The identifier starts with NOTE but continues without whitespace.',
        },
        note: {
          label: 'NOTE identifier',
          condition: 'The identifier is NOTE.',
        },
        style: {
          label: 'STYLE identifier',
          condition: 'The identifier is STYLE.',
        },
        region: {
          label: 'REGION identifier',
          condition: 'The identifier is REGION.',
        },
      },
      id: 'unit.parseWebVttCues.identifiers',
    },
    unknownMarker: {
      title: 'does not classify a prefix match as a metadata block',
      condition: 'A body block has no timing line and only resembles a recognized marker.',
      expectedResult:
        'Yields error 3114 with the start offset of the unknown block and ends iteration.',
      patterns: {
        note: {
          label: 'NOTE suffix',
          condition: 'The marker has a joined suffix after NOTE.',
        },
        style: {
          label: 'STYLE suffix',
          condition: 'The marker has a joined suffix after STYLE.',
        },
        region: {
          label: 'REGION suffix',
          condition: 'The marker has a joined suffix after REGION.',
        },
      },
      id: 'unit.parseWebVttCues.unknownMarker',
    },
    whitespace: {
      title: 'preserves whitespace-only lines and outer body whitespace',
      condition:
        'A cue contains a space-only first line, leading and trailing spaces, and a tab-only line.',
      expectedResult: 'Preserves every body character except the final line terminator.',
      id: 'unit.parseWebVttCues.whitespace',
    },
    rawMarkup: {
      title: 'leaves cue markup and character references for later conversion',
      condition: 'The body contains a voice span, ruby, an internal timestamp, and an escaped tag.',
      expectedResult: 'Returns the original body string without decoding or removing markup.',
      id: 'unit.parseWebVttCues.rawMarkup',
    },
    newlines: {
      title: 'normalizes supported line terminators without losing body lines',
      condition: 'A cue has two text lines.',
      expectedResult: 'Returns one cue with an LF between its body lines.',
      patterns: {
        lf: {
          label: 'line feed',
          condition: 'The document uses LF line endings.',
        },
        crlf: {
          label: 'carriage return and line feed',
          condition: 'The document uses CRLF line endings.',
        },
        cr: {
          label: 'carriage return',
          condition: 'The document uses CR line endings.',
        },
      },
      id: 'unit.parseWebVttCues.newlines',
    },
    finalLine: {
      title: 'returns the final cue with or without a terminating empty line',
      condition: 'The final cue contains one body line.',
      expectedResult: 'Returns the body once without a trailing line terminator.',
      patterns: {
        none: {
          label: 'no terminator',
          condition: 'The input ends after the body text.',
        },
        line: {
          label: 'one terminator',
          condition: 'One line terminator follows the body.',
        },
        blank: {
          label: 'empty line',
          condition: 'An empty line follows the body.',
        },
      },
      id: 'unit.parseWebVttCues.finalLine',
    },
    nullCharacter: {
      title: 'replaces null characters while retaining surrounding text',
      condition: 'A body contains a null character.',
      expectedResult: 'Returns a replacement character in the same position.',
      id: 'unit.parseWebVttCues.nullCharacter',
    },
    damagedMiddle: {
      title: 'retains a damaged cue between two valid cues',
      condition: 'Only the middle cue has an unreadable start time.',
      expectedResult:
        'Yields three success results in order and preserves the middle end time and body with a start-time error.',
      id: 'unit.parseWebVttCues.damagedMiddle',
    },
    timingParts: {
      title: 'keeps independently readable values from malformed timing lines',
      condition: 'A timing line has missing or invalid timestamp fields.',
      expectedResult: 'Uses null only for unreadable times and reports each affected field.',
      patterns: {
        missingStart: {
          label: 'missing start',
          condition: 'No timestamp precedes the arrow.',
        },
        missingEnd: {
          label: 'missing end',
          condition: 'No timestamp follows the arrow.',
        },
        invalidEnd: {
          label: 'invalid end',
          condition: 'The end timestamp is not valid.',
        },
        bothInvalid: {
          label: 'both invalid',
          condition: 'Neither timestamp is valid.',
        },
      },
      id: 'unit.parseWebVttCues.timingParts',
    },
    invalidRange: {
      title: 'retains parsed times when the range is not positive',
      condition: 'Both timestamps are readable but the end is not after the start.',
      expectedResult: 'Preserves both numeric times and records a range error.',
      patterns: {
        equal: {
          label: 'equal endpoints',
          condition: 'The times are equal.',
        },
        reversed: {
          label: 'reversed range',
          condition: 'The end precedes the start.',
        },
      },
      id: 'unit.parseWebVttCues.invalidRange',
    },
    multipleArrows: {
      title: 'reports multiple timing separators without discarding readable values',
      condition: 'A timing line contains a second arrow after valid start and end timestamps.',
      expectedResult: 'Retains the first start and end times and reports the extra separator.',
      id: 'unit.parseWebVttCues.multipleArrows',
    },
    missingBlank: {
      title: 'resumes at the next timing line when a separator is missing',
      condition: 'A new timing line immediately follows a cue body without an empty line.',
      expectedResult: 'Returns two cues and keeps the previous body line with the first cue.',
      id: 'unit.parseWebVttCues.missingBlank',
    },
    headerBoundary: {
      title: 'resumes at a timing line after header metadata without a blank line',
      condition: 'The first timing line follows header metadata directly.',
      expectedResult: 'Returns the cue without consuming its timing line as metadata.',
      id: 'unit.parseWebVttCues.headerBoundary',
    },
    noteBoundary: {
      title: 'resumes at a timing line after a comment without a blank line',
      condition: 'A NOTE block has a comment line followed directly by timings.',
      expectedResult: 'Skips the comment and returns the following cue.',
      id: 'unit.parseWebVttCues.noteBoundary',
    },
    emptyBody: {
      title: 'distinguishes an empty cue body from a missing cue',
      condition: 'One timing line is followed by an empty line before the next cue.',
      expectedResult: 'Returns an empty string for the first body and retains the next cue.',
      id: 'unit.parseWebVttCues.emptyBody',
    },
    allTimingErrors: {
      title: 'retains every identifiable cue when all have timing errors',
      condition: 'Each of two identifiable cues has unreadable timestamps.',
      expectedResult:
        'Returns both cues with null times, their original bodies, and timing errors.',
      id: 'unit.parseWebVttCues.allTimingErrors',
    },
    unknownBlock: {
      title: 'reports an unidentified body block during iteration',
      condition: 'A nonempty body block has neither timings nor a recognized metadata marker.',
      expectedResult:
        'Yields error 3114 with the start offset of the unknown block and ends iteration.',
      id: 'unit.parseWebVttCues.unknownBlock',
    },
    laterUnknownBlock: {
      title: 'reports a structural failure when iteration reaches an unknown block',
      condition: 'A valid cue is followed by an unidentified block and then another valid cue.',
      expectedResult:
        'Yields the successful first cue, then error 3114 with the unknown block offset and no further cues.',
      id: 'unit.parseWebVttCues.laterUnknownBlock',
    },
    normalizedOffset: {
      title: 'reports the unknown block offset in normalized UTF-16 code units',
      condition:
        'The prefix before the block contains CRLF line endings, Japanese text, and an emoji.',
      expectedResult:
        'The 3114 cause offset equals the length of the prefix after CRLF is normalized to LF.',
      id: 'unit.parseWebVttCues.normalizedOffset',
    },
    repeatedText: {
      title: 'keeps repeated text in separate cues',
      condition: 'Two consecutive cues contain the same body.',
      expectedResult: 'Returns both cues with their own times and unchanged text.',
      id: 'unit.parseWebVttCues.repeatedText',
    },
  },
} as const satisfies CaseSuite
