import type { CaseSuite } from '#test/cases/types'

/** 続き取得の参照位置，失効，ページ生成と利用記録の検証条件． */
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
    unexpected: {
      id: 'unit.readNextTranscriptPage.unexpected',
      title: 'propagates an unexpected store exception',
      condition: 'Updating usage throws after a successful lookup.',
      expectedResult: 'The original exception reaches the caller by reference.',
    },
  },
} satisfies CaseSuite
