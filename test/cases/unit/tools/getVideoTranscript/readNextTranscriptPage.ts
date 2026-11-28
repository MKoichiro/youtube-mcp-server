import type { CaseSuite } from '#test/cases/types'

/** Check continuation offsets, expiry, page creation and access tracking. */
export const readNextTranscriptPageSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/readNextTranscriptPage.test.ts',
  cases: {
    malformed: {
      id: 'unit.readNextTranscriptPage.malformed',
      title: 'rejects a malformed cursor before accessing the store',
      condition: 'The cursor contains an illegal character.',
      expectedResult:
        'Returns INPUT_INVALID_TRANSCRIPT_CURSOR (2006) with empty params and no cause before any store operation.',
    },
    missing: {
      id: 'unit.readNextTranscriptPage.missing',
      title: 'reports an unavailable saved transcript',
      condition: 'The cursor is valid but its ID cannot be found.',
      expectedResult:
        'Looks up the decoded ID once and returns TRANSCRIPT_RESULT_UNAVAILABLE (3117) with empty params and no cause, without touching the ID.',
    },
    invalidPosition: {
      id: 'unit.readNextTranscriptPage.invalidPosition',
      title: 'rejects positions outside the readable transcript',
      condition: 'A valid cursor identifies a stored transcript.',
      expectedResult:
        'Returns INPUT_INVALID_TRANSCRIPT_CURSOR (2006) with empty params and no cause after lookup, without updating usage.',
      patterns: {
        noSegments: {
          label: 'empty transcript',
          condition: 'Position zero points to an empty segment array.',
        },
        missingSegment: {
          label: 'missing segment',
          condition: 'The index equals the array length.',
        },
        textEnd: { label: 'text end', condition: 'A positive offset equals the UTF-16 length.' },
        pastText: { label: 'past text', condition: 'The offset is greater than the text length.' },
        nullText: { label: 'null text', condition: 'The offset is positive for a null body.' },
        emptyText: {
          label: 'empty text',
          condition: 'The offset is positive for an empty string.',
        },
        surrogate: {
          label: 'surrogate pair',
          condition: 'The offset is between two UTF-16 units of an emoji.',
        },
        combining: {
          label: 'combining mark',
          condition: 'The offset is between a letter and its accent mark.',
        },
        joinedEmoji: {
          label: 'joined emoji',
          condition: 'The offset is inside an emoji joined with a zero-width joiner.',
        },
        lineBreak: {
          label: 'line break',
          condition: 'The offset is between the carriage return and line feed.',
        },
      },
    },
    segmentStart: {
      id: 'unit.readNextTranscriptPage.segmentStart',
      title: 'reads a segment with no text from offset zero',
      condition: 'The cursor points to the start of an existing segment.',
      expectedResult:
        'Returns the full segment and a null next cursor, then records the valid use before returning.',
      patterns: {
        nullText: {
          label: 'null body',
          condition: 'The segment includes an error and a null body.',
        },
        emptyText: {
          label: 'empty body',
          condition: 'The segment has an empty string and valid times.',
        },
      },
    },
    fragment: {
      id: 'unit.readNextTranscriptPage.fragment',
      title: 'resumes a later segment at a valid grapheme boundary',
      condition: 'A cursor points just after a joined emoji in the second segment.',
      expectedResult:
        'Returns the marked suffix and the following whole segment and touches the decoded ID after lookup.',
    },
    pageLimit: {
      id: 'unit.readNextTranscriptPage.pageLimit',
      title: 'reports a page that cannot fit without recording usage',
      condition: 'The position exists but the entire error message cannot fit in a page.',
      expectedResult:
        'Returns TRANSCRIPT_PAGE_TOO_LARGE (3115) with limitCharacters set to 50000 and no cause after lookup, without updating usage.',
    },
    expiryDuringRead: {
      id: 'unit.readNextTranscriptPage.expiryDuringRead',
      title: 'discards the page if the saved transcript expires during the read',
      condition: 'The store clock reaches the deadline between lookup and usage update.',
      expectedResult:
        'Returns TRANSCRIPT_RESULT_UNAVAILABLE (3117) with empty params and no cause and leaves the expired ID absent.',
    },
    interruptedAtEntry: {
      id: 'unit.readNextTranscriptPage.interruptedAtEntry',
      title: 'checks the request before decoding the cursor',
      condition: 'The request is already interrupted when the read begins.',
      expectedResult: 'Propagates the same reason before decoding or accessing the store.',
    },
    interruptedDuringDecode: {
      id: 'unit.readNextTranscriptPage.interruptedDuringDecode',
      title: 'checks the request after cursor decoding',
      condition: 'Decoding reports an invalid cursor and interrupts the request.',
      expectedResult:
        'Propagates the same reason before returning the cursor error or accessing the store.',
    },
    interruptedDuringLookup: {
      id: 'unit.readNextTranscriptPage.interruptedDuringLookup',
      title: 'checks the request after store lookup',
      condition: 'Lookup reports an unavailable transcript and interrupts the request.',
      expectedResult:
        'Propagates the same reason before returning the lookup error or touching the ID.',
    },
    interruptedDuringValidation: {
      id: 'unit.readNextTranscriptPage.interruptedDuringValidation',
      title: 'checks the request after validating the stored position',
      condition: 'Reading the segments interrupts the request and yields no readable position.',
      expectedResult:
        'Propagates the same reason before returning the position error, building a page, or updating usage.',
    },
    interruptedDuringBuild: {
      id: 'unit.readNextTranscriptPage.interruptedDuringBuild',
      title: 'interrupts page construction before recording usage',
      condition: 'Reading the language while building the page interrupts the request.',
      expectedResult: 'Propagates the same reason after lookup and leaves usage untouched.',
    },
    sharedDeadline: {
      id: 'unit.readNextTranscriptPage.sharedDeadline',
      title: 'passes one request check to page construction and the usage update',
      condition: 'A valid cursor resumes inside a segment and the request remains active.',
      expectedResult: 'Builds the requested suffix and touches the decoded ID with the same check.',
    },
    unexpected: {
      id: 'unit.readNextTranscriptPage.unexpected',
      title: 'propagates an unexpected store exception',
      condition: 'Updating usage throws after a successful lookup.',
      expectedResult: 'The original exception reaches the caller by reference.',
    },
  },
} satisfies CaseSuite
