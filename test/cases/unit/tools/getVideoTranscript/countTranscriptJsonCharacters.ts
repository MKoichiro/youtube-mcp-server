import type { CaseSuite } from '#test/cases/types'

/** Check the character counts and boundaries used when splitting transcript pages. */
export const countTranscriptJsonCharactersSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/countTranscriptJsonCharacters.test.ts',
  cases: {
    limits: {
      id: 'unit.countTranscriptJsonCharacters.limits',
      title: 'returns an exact or capped JSON character count',
      condition: 'A fixed ASCII subtitle segment is counted with a valid character limit.',
      expectedResult: 'Returns the exact count when it fits, otherwise the limit plus one.',
      patterns: {
        emptyText: {
          label: 'empty subtitle text',
          condition: 'The complete empty-text segment has 43 JSON characters and fits the limit.',
        },
        exact: {
          label: 'exact limit',
          condition: 'The complete segment has exactly as many characters as the limit.',
        },
        oneOver: {
          label: 'one character over',
          condition: 'The segment exceeds the limit by one character.',
        },
        farOver: {
          label: 'far over the limit',
          condition: 'A large segment exceeds the limit by many characters.',
        },
        zero: {
          label: 'zero limit',
          condition: 'A nonempty JSON object is counted with limit zero.',
        },
        negativeZero: {
          label: 'negative zero limit',
          condition: 'The numeric limit is negative zero, which has the same limit as zero.',
        },
        maximum: {
          label: 'maximum safe limit',
          condition: 'A short segment is counted with Number.MAX_SAFE_INTEGER.',
        },
      },
    },
    unicode: {
      id: 'unit.countTranscriptJsonCharacters.unicode',
      title: 'counts the complete JSON rather than adding the raw text count',
      condition:
        'The text contains characters whose UTF-16 or grapheme behavior matters at JSON string boundaries.',
      expectedResult:
        'Matches the independently specified count of the complete JSON, including surrounding quotes.',
      patterns: {
        japanese: {
          label: 'Japanese text',
          condition: 'Three Japanese characters appear in the text.',
        },
        emoji: {
          label: 'surrogate pair emoji',
          condition: 'A single emoji occupies two UTF-16 code units.',
        },
        family: {
          label: 'family emoji',
          condition: 'A family joined by zero-width joiners forms one grapheme.',
        },
        flag: {
          label: 'regional indicator flag',
          condition: 'Two regional indicators form one flag grapheme.',
        },
        combiningLetter: {
          label: 'letter with combining accent',
          condition: 'A letter and combining accent form one grapheme.',
        },
        leadingCombining: {
          label: 'leading combining accent',
          condition:
            'A leading combining accent joins the preceding JSON quote, so adding one raw-text grapheme would overcount.',
        },
        trailingPrepend: {
          label: 'trailing prepend character',
          condition:
            'U+0600 joins the following JSON quote, so adding one raw-text grapheme would overcount.',
        },
        bothBoundaries: {
          label: 'both JSON quote boundaries',
          condition: 'A leading combining accent and trailing U+0600 join the two JSON quotes.',
        },
        letterAfterCombining: {
          label: 'letter after leading accent',
          condition: 'A letter follows a leading accent that joins the opening JSON quote.',
        },
        decimalTimes: {
          label: 'decimal timestamps',
          condition: 'Decimal start and end values add characters to the JSON outside the text.',
        },
      },
    },
    escapes: {
      id: 'unit.countTranscriptJsonCharacters.escapes',
      title: 'includes JSON escapes in the count',
      condition: 'A single subtitle text contains characters that JSON.stringify escapes.',
      expectedResult:
        'Counts the serialized escape characters, not the raw text length or raw grapheme count.',
      patterns: {
        quote: {
          label: 'quotation mark',
          condition: 'A quotation mark becomes two ASCII JSON characters.',
        },
        backslash: {
          label: 'backslash',
          condition: 'A backslash becomes two ASCII JSON characters.',
        },
        newline: {
          label: 'line feed',
          condition: 'A line feed becomes a two-character escape.',
        },
        tab: {
          label: 'tab',
          condition: 'A tab becomes a two-character escape.',
        },
        crlf: {
          label: 'CRLF',
          condition: 'CRLF is one raw grapheme but becomes four ASCII JSON characters.',
        },
        control: {
          label: 'null control character',
          condition: 'A null character becomes a six-character Unicode escape.',
        },
        loneSurrogate: {
          label: 'unpaired surrogate',
          condition: 'An unpaired surrogate becomes a six-character Unicode escape.',
        },
      },
    },
    pageData: {
      id: 'unit.countTranscriptJsonCharacters.pageData',
      title: 'includes all fragment, error, and page fields',
      condition: 'The value is the actual returned shape, including fields outside subtitle text.',
      expectedResult:
        'Matches a fixed complete-JSON count, including metadata and the actual cursor where present.',
      patterns: {
        fragment: {
          label: 'normal fragment',
          condition: 'The segment includes partial true.',
        },
        partialError: {
          label: 'unreadable fields',
          condition: 'The segment has null values and an error message.',
        },
        errorFragment: {
          label: 'fragment with a partial error',
          condition: 'A readable text fragment retains its error and partial true.',
        },
        emptyPage: {
          label: 'empty page',
          condition: 'All five page fields are present, with no segments and nextCursor null.',
        },
        unknownAutomatic: {
          label: 'unknown automatic language',
          condition: 'The language is null and subtitleType is automatic.',
        },
        cursorPage: {
          label: 'page with a real cursor',
          condition: 'A normal segment and an actual codec-generated nextCursor are included.',
        },
        errorCursorPage: {
          label: 'error fragment and real cursor',
          condition:
            'The page includes an error fragment and an actual codec-generated nextCursor.',
        },
      },
    },
    beforeSerialization: {
      id: 'unit.countTranscriptJsonCharacters.beforeSerialization',
      title: 'checks the deadline before serializing the input',
      condition: 'The deadline check throws before JSON serialization can read the subtitle text.',
      expectedResult: 'Propagates the same reason and leaves the text getter unread.',
    },
    scanDeadline: {
      id: 'unit.countTranscriptJsonCharacters.scanDeadline',
      title: 'interrupts the grapheme scan when the deadline is reached',
      condition:
        'After JSON serialization starts, a deadline check throws once the iterator has reached the specified position.',
      expectedResult:
        'Propagates the same reason and stops reading the iterator at the expected checkpoint.',
      patterns: {
        beforeFirstRead: {
          label: 'before the first grapheme',
          condition:
            'The deadline has elapsed during serialization, before the first iterator read.',
          expectedResult: 'Propagates the same reason before reading any grapheme.',
        },
        duringScan: {
          label: 'between periodic checks',
          condition: 'The deadline elapses after 1,025 graphemes of a long segment.',
          expectedResult: 'Propagates the same reason at 2,048 graphemes, before reading the rest.',
        },
        afterEnd: {
          label: 'after reaching the end',
          condition:
            'The deadline elapses on the end-of-input read after the 43 graphemes of an empty-text segment.',
          expectedResult: 'Propagates the same reason before returning the exact count.',
        },
        afterLimit: {
          label: 'after the first excess grapheme',
          condition: 'The limit is two and the deadline elapses on the third grapheme.',
          expectedResult: 'Propagates the same reason before returning the capped count.',
        },
      },
    },
    frozenInput: {
      id: 'unit.countTranscriptJsonCharacters.frozenInput',
      title: 'leaves the returned data unchanged',
      condition: 'A page, its segment array, and its segment are frozen before counting.',
      expectedResult: 'Counts the complete JSON without changing values or the frozen objects.',
    },
    invalidLimit: {
      id: 'unit.countTranscriptJsonCharacters.invalidLimit',
      title: 'rejects invalid character limits',
      condition: 'The supplied character limit is not a nonnegative safe integer.',
      expectedResult: 'Throws RangeError.',
      patterns: {
        negative: {
          label: 'negative limit',
          condition: 'The limit is -1.',
        },
        fraction: {
          label: 'fractional limit',
          condition: 'The limit is 0.5.',
        },
        nan: {
          label: 'NaN limit',
          condition: 'The limit is NaN.',
        },
        infinity: {
          label: 'infinite limit',
          condition: 'The limit is positive infinity.',
        },
        negativeInfinity: {
          label: 'negative infinite limit',
          condition: 'The limit is negative infinity.',
        },
        unsafe: {
          label: 'unsafe limit',
          condition: 'The limit exceeds Number.MAX_SAFE_INTEGER.',
        },
      },
    },
  },
} as const satisfies CaseSuite
