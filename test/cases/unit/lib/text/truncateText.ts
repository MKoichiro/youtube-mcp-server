import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const truncateTextSuite = {
  testFile: 'test/unit/lib/text/truncateText.test.ts',
  cases: {
    truncatesPastLimit: {
      id: 'unit.truncateText.truncatesPastLimit',
      title: 'returns the leading characters when the text exceeds the limit',
      condition: 'The text has more characters than the limit.',
      expectedResult: 'Returns the first characters up to the limit and truncated true.',
      patterns: {
        zero: {
          label: 'limit 0',
          condition: 'A non-empty text is limited to zero characters.',
          expectedResult: 'Returns an empty string and truncated true.',
        },
        one: {
          label: 'limit 1',
          condition: 'A three-character text is limited to one character.',
        },
        oneOverLimit: {
          label: 'one character over the limit',
          condition: 'A text of N+1 characters is limited to N characters.',
        },
        fiveHundred: {
          label: 'limit 500',
          condition: 'A text of 501 characters is limited to 500 characters.',
        },
      },
    },
    keepsTextWithinLimit: {
      id: 'unit.truncateText.keepsTextWithinLimit',
      title: 'returns the whole text when it fits within the limit',
      condition: 'The text has no character after the limit.',
      expectedResult: 'Returns the same text and truncated false.',
      patterns: {
        exactLimit: {
          label: 'exactly at the limit',
          condition: 'A text of N characters is limited to N characters.',
        },
        belowLimit: {
          label: 'below the limit',
          condition: 'A two-character text is limited to three characters.',
        },
        exactFiveHundred: {
          label: 'exactly 500 characters',
          condition: 'A text of 500 characters is limited to 500 characters.',
        },
        emptyWithLimit: {
          label: 'an empty text',
          condition: 'An empty text is limited to three characters.',
        },
        emptyWithZero: {
          label: 'an empty text with limit 0',
          condition: 'An empty text is limited to zero characters.',
        },
      },
    },
    graphemeClusters: {
      id: 'unit.truncateText.graphemeClusters',
      title: 'counts grapheme clusters and never splits one',
      condition: 'The text contains characters that are not one UTF-16 code unit per cluster.',
      expectedResult: 'Counts each cluster as one character and keeps it whole.',
      patterns: {
        japanese: {
          label: 'Japanese text',
          condition: 'Five Japanese characters are limited to three characters.',
        },
        combiningMark: {
          label: 'a combining mark',
          condition: 'Two letters followed by a combining accent are limited to one character.',
        },
        emoji: {
          label: 'an emoji',
          condition: 'Three surrogate pair emoji are limited to two characters.',
        },
        familyEmoji: {
          label: 'a family emoji',
          condition: 'Two zero-width-joiner family emoji are limited to one character.',
        },
        crlf: {
          label: 'CRLF',
          condition: 'A text with CRLF between two letters is limited to two characters.',
          expectedResult: 'Keeps both the CR and the LF as one character.',
        },
      },
    },
    preservesText: {
      id: 'unit.truncateText.preservesText',
      title: 'returns a prefix of the original text without other changes',
      condition:
        'The text has surrounding spaces, decomposed characters, and line breaks, and may be truncated.',
      expectedResult:
        'Does not trim, normalize, convert line breaks, or append an ellipsis to the result.',
    },
    largeLimit: {
      id: 'unit.truncateText.largeLimit',
      title: 'finishes at the end of the text with a very large limit',
      condition: 'A short text is limited to Number.MAX_SAFE_INTEGER characters.',
      expectedResult: 'Returns the same text and truncated false.',
    },
  },
} as const satisfies CaseSuite
