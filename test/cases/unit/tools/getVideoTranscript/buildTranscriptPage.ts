import type { CaseSuite } from '#test/cases/types'

/** Check transcript page limits, splitting, rereading and protection against input mutation. */
export const buildTranscriptPageSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/buildTranscriptPage.test.ts',
  cases: {
    basic: {
      id: 'unit.buildTranscriptPage.basic',
      title: 'returns the requested whole segments and metadata',
      condition: 'The requested position is valid and all remaining data fits one page.',
      expectedResult:
        'Returns the expected metadata and segments with nextCursor null; only resumed text has partial true.',
      patterns: {
        empty: {
          label: 'empty transcript',
          condition: 'The transcript contains no segments.',
        },
        automatic: {
          label: 'unknown automatic language',
          condition: 'Language is null and subtitleType is automatic.',
        },
        mixed: {
          label: 'normal and partially unreadable segments',
          condition:
            'The source includes duplicate text, empty text, and null fields with an error.',
        },
        suffix: {
          label: 'later segment',
          condition: 'The read position starts at the second segment.',
        },
        resumed: {
          label: 'last text fragment',
          condition: 'The read position starts after an emoji within a segment.',
        },
      },
    },
    boundary: {
      id: 'unit.buildTranscriptPage.boundary',
      title: 'uses the complete JSON limit when choosing a page',
      condition: 'The source is placed at a known page-size boundary.',
      expectedResult:
        'Returns a fitting page with the correct segment boundary or text fragment and next cursor.',
      patterns: {
        terminalExact: {
          label: 'exact terminal page',
          condition: 'One ASCII segment produces a complete page of exactly 50,000 characters.',
        },
        terminalOver: {
          label: 'terminal page one character over',
          condition:
            'One ASCII segment would produce a complete unsplit page of 50,001 characters.',
        },
        cursorExact: {
          label: 'exact page with cursor',
          condition:
            'One segment and a real cursor occupy exactly 50,000 characters, with a large segment still unread.',
        },
        cursorOver: {
          label: 'cursor makes the whole segment too large',
          condition:
            'One segment and a real cursor would occupy 50,001 characters, with a large segment still unread.',
        },
        terminalRescue: {
          label: 'shorter terminal cursor',
          condition:
            'A first segment does not fit with a cursor, but adding the final empty segment and using null fits.',
        },
        acceptedPrefix: {
          label: 'last valid whole prefix',
          condition:
            'An additional whole segment fits with null but not the real cursor, and the remaining tail cannot fit.',
        },
        ordinary: {
          label: 'whole segments across pages',
          condition: 'Three ordinary segments each contain 30,000 ASCII characters.',
        },
        hugeAfterNormal: {
          label: 'large segment after a normal segment',
          condition: 'A short ordinary segment precedes a segment that requires text splitting.',
        },
      },
    },
    traversal: {
      id: 'unit.buildTranscriptPage.traversal',
      title: 'reconstructs the original transcript across all pages',
      condition: 'A transcript is read repeatedly using each returned cursor.',
      expectedResult:
        'Every complete page fits 50,000 graphemes; positions advance at text boundaries, fragments preserve errors and times, and concatenation has no loss or duplication.',
      patterns: {
        ascii: {
          label: 'large ASCII segment',
          condition: 'One text contains 120,000 ASCII characters.',
        },
        escaped: {
          label: 'escaped text',
          condition: 'The text repeats quotation marks, backslashes, line feeds, and tabs.',
        },
        crlf: {
          label: 'CRLF boundaries',
          condition:
            'The text repeats CRLF, whose serialized count exceeds its raw grapheme count.',
        },
        family: {
          label: 'family emoji',
          condition: 'The text repeats a family emoji joined by zero-width joiners.',
        },
        combining: {
          label: 'combining accents',
          condition: 'The text repeats a letter followed by a combining accent.',
        },
        prepend: {
          label: 'JSON quote boundaries',
          condition:
            'A leading combining accent and repeated U+0600 plus letters exercise JSON grapheme boundaries.',
        },
        surrogate: {
          label: 'unpaired surrogates',
          condition: 'The text repeats an unpaired surrogate that JSON.stringify escapes.',
        },
        mixed: {
          label: 'partial error and adjacent segments',
          condition:
            'A large readable text with null times and an error appears between ordinary and null-text segments.',
        },
        many: {
          label: 'many short segments',
          condition: 'Ten thousand short segments require multiple pages.',
        },
      },
    },
    impossible: {
      id: 'unit.buildTranscriptPage.impossible',
      title: 'reports an unrepresentable page',
      condition: 'Required fields that cannot be split exceed the character limit.',
      expectedResult: 'Returns null instead of an oversized or empty-progress page.',
      patterns: {
        metadataEmpty: {
          label: 'oversized metadata with no segments',
          condition: 'An empty transcript has a language string exceeding the page limit.',
        },
        metadataText: {
          label: 'oversized metadata with text',
          condition: 'A transcript with readable text has metadata exceeding the page limit.',
        },
        nullError: {
          label: 'null text with oversized error',
          condition: 'The text is null and the error message exceeds the page limit.',
        },
        emptyError: {
          label: 'empty text with oversized error',
          condition: 'The text is empty and the error message exceeds the page limit.',
        },
        textError: {
          label: 'readable text with oversized error',
          condition: 'The text is nonempty but the error message alone exceeds the page limit.',
        },
      },
    },
    invalid: {
      id: 'unit.buildTranscriptPage.invalid',
      title: 'rejects an invalid internal position',
      condition: 'The supplied position does not identify a readable segment or grapheme boundary.',
      expectedResult: 'Throws RangeError.',
      patterns: {
        negativeIndex: {
          label: 'negative index',
          condition: 'The segment index is -1.',
        },
        fractionalIndex: {
          label: 'fractional index',
          condition: 'The segment index is 0.5.',
        },
        nanIndex: {
          label: 'NaN index',
          condition: 'The segment index is NaN.',
        },
        infiniteIndex: {
          label: 'infinite index',
          condition: 'The segment index is positive infinity.',
        },
        unsafeIndex: {
          label: 'unsafe index',
          condition: 'The segment index exceeds Number.MAX_SAFE_INTEGER.',
        },
        missingIndex: {
          label: 'missing segment',
          condition: 'The segment index points past the last segment.',
        },
        emptyIndex: {
          label: 'nonzero index in an empty transcript',
          condition: 'An empty transcript receives segment index 1.',
        },
        negativeOffset: {
          label: 'negative offset',
          condition: 'The text offset is -1.',
        },
        fractionalOffset: {
          label: 'fractional offset',
          condition: 'The text offset is 0.5.',
        },
        nanOffset: {
          label: 'NaN offset',
          condition: 'The text offset is NaN.',
        },
        infiniteOffset: {
          label: 'infinite offset',
          condition: 'The text offset is positive infinity.',
        },
        unsafeOffset: {
          label: 'unsafe offset',
          condition: 'The text offset exceeds Number.MAX_SAFE_INTEGER.',
        },
        pastEnd: {
          label: 'offset beyond text',
          condition: 'The text offset points beyond the text.',
        },
        end: {
          label: 'offset at nonempty text end',
          condition: 'The text offset points exactly at the end of a nonempty text.',
        },
        emoji: {
          label: 'offset within emoji',
          condition: 'The text offset splits a surrogate pair.',
        },
        accent: {
          label: 'offset within combining sequence',
          condition: 'The text offset splits a letter and its combining accent.',
        },
        nullOffset: {
          label: 'nonzero offset with null text',
          condition: 'A null text receives offset 1.',
        },
        emptyOffset: {
          label: 'nonzero offset with empty text',
          condition: 'An empty text receives offset 1.',
        },
      },
    },
    deadlineAtEntry: {
      id: 'unit.buildTranscriptPage.deadlineAtEntry',
      title: 'checks the request deadline before reading the transcript',
      condition: 'The deadline check throws as page construction begins.',
      expectedResult: 'The same reason escapes and the segments are never read.',
    },
    deadlineDuringCounting: {
      id: 'unit.buildTranscriptPage.deadlineDuringCounting',
      title: 'forwards the same deadline check to every kind of character count',
      condition: 'A segment fits the raw text limit but its serialized form needs a partial page.',
      expectedResult:
        'The frame, whole segment, fragment, and final page counts all receive the request check.',
    },
    deadlineAfterSegment: {
      id: 'unit.buildTranscriptPage.deadlineAfterSegment',
      title: 'checks the deadline before returning an impossible page after segment scanning',
      condition:
        'The deadline expires right after counting a null-text segment with a large error.',
      expectedResult: 'The same reason escapes before the function can return null.',
    },
    deadlineDuringSearch: {
      id: 'unit.buildTranscriptPage.deadlineDuringSearch',
      title: 'detects the deadline when a fragment candidate ends at the end of the segment',
      condition: 'A one-character segment has an error too large to fit in a page.',
      expectedResult:
        'The same reason escapes without slicing another candidate or returning a page result.',
      patterns: {
        first: {
          label: 'the first candidate',
          condition: 'The deadline expires during the first candidate slice.',
        },
        last: {
          label: 'the last candidate',
          condition: 'The deadline expires during the final one-grapheme candidate slice.',
        },
      },
    },
    isolated: {
      id: 'unit.buildTranscriptPage.isolated',
      title: 'isolates returned objects from the source and later pages',
      condition:
        'The transcript and its nested objects are frozen; returned metadata, segments, and errors are then changed.',
      expectedResult:
        'The source stays unchanged, and another call returns the original data using independent objects.',
    },
    resumedFailure: {
      id: 'unit.buildTranscriptPage.resumedFailure',
      title: 'reports an impossible later page after returning an earlier valid page',
      condition:
        'A readable normal segment precedes a null-text segment whose error alone exceeds the page limit.',
      expectedResult:
        'The first page succeeds and points to the second segment; requesting that position returns null.',
    },
  },
} as const satisfies CaseSuite
