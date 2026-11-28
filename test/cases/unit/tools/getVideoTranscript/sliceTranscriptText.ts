import type { CaseSuite } from '#test/cases/types'

/** Check the character counts and boundaries used when splitting transcript pages. */
export const sliceTranscriptTextSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/sliceTranscriptText.test.ts',
  cases: {
    ordinary: {
      id: 'unit.sliceTranscriptText.ordinary',
      title: 'returns text and the original UTF-16 continuation offset',
      condition: 'The start offset is a valid boundary and the character limit is valid.',
      expectedResult: 'Returns the fixed expected substring and null only when no text remains.',
      patterns: {
        prefix: {
          label: 'prefix',
          condition: 'The first two characters are requested from a longer ASCII string.',
        },
        middle: {
          label: 'middle',
          condition: 'The request starts after two characters and leaves a suffix.',
        },
        exact: {
          label: 'exact remainder',
          condition: 'The requested length equals the remaining text length.',
        },
        above: {
          label: 'larger than remainder',
          condition: 'The requested length exceeds the remaining text length.',
        },
        empty: {
          label: 'empty text',
          condition: 'The empty text is requested with a positive limit.',
        },
        emptyZero: {
          label: 'empty text and zero limit',
          condition: 'The empty text is requested with limit zero.',
        },
        end: {
          label: 'end position',
          condition: 'The offset equals the text length.',
        },
        endZero: {
          label: 'end position and zero limit',
          condition: 'The offset equals the text length and the limit is zero.',
        },
        zero: {
          label: 'zero limit with remaining text',
          condition: 'The request begins at a nonzero position and has limit zero.',
        },
        maximum: {
          label: 'maximum safe limit',
          condition: 'A short remainder is requested with Number.MAX_SAFE_INTEGER.',
        },
        negativeZero: {
          label: 'negative zero arguments',
          condition: 'The start offset and limit are negative zero.',
        },
      },
    },
    clusters: {
      id: 'unit.sliceTranscriptText.clusters',
      title: 'keeps complete graphemes and reports UTF-16 offsets',
      condition:
        'The text includes a grapheme represented by multiple code units or a lone surrogate.',
      expectedResult: 'Returns the fixed complete cluster and advances by its UTF-16 length.',
      patterns: {
        combining: {
          label: 'combining accent',
          condition: 'The first cluster is e followed by a combining accent.',
        },
        emoji: {
          label: 'surrogate pair emoji',
          condition: 'The first cluster is an emoji.',
        },
        family: {
          label: 'family emoji',
          condition: 'The first cluster is a joined family emoji.',
        },
        flag: {
          label: 'flag',
          condition: 'The first cluster is a regional indicator flag.',
        },
        crlf: {
          label: 'CRLF',
          condition: 'The first cluster is CRLF.',
        },
        prepend: {
          label: 'prepend character',
          condition: 'The first cluster is U+0600 followed by a letter.',
        },
        loneHigh: {
          label: 'unpaired high surrogate',
          condition: 'The text starts with a high surrogate that has no low surrogate.',
        },
        loneLow: {
          label: 'unpaired low surrogate',
          condition: 'The text starts with a low surrogate that has no high surrogate.',
        },
        afterEmoji: {
          label: 'start after an emoji',
          condition: 'The request begins immediately after a complete surrogate pair.',
        },
        afterFlag: {
          label: 'start after a flag',
          condition: 'The request begins after two regional indicators forming a flag.',
        },
      },
    },
    invalidBoundary: {
      id: 'unit.sliceTranscriptText.invalidBoundary',
      title: 'rejects a start inside an original grapheme',
      condition: 'The offset is numerically in range but splits a grapheme in the original text.',
      expectedResult: 'Throws RangeError even when the requested limit is zero.',
      patterns: {
        surrogatePair: {
          label: 'inside surrogate pair',
          condition: 'The offset points to an emoji low surrogate.',
        },
        combining: {
          label: 'before combining accent',
          condition: 'The offset points to the accent following its letter.',
        },
        familyJoiner: {
          label: 'before family joiner',
          condition: 'The offset points to a family emoji joiner.',
        },
        familyMember: {
          label: 'before family member',
          condition: 'The offset points to a later family member inside the joined emoji.',
        },
        flag: {
          label: 'between flag indicators',
          condition: 'The offset is between the two regional indicators.',
        },
        crlf: {
          label: 'between CR and LF',
          condition: 'The offset points to the LF in CRLF.',
        },
        prepend: {
          label: 'after prepend character',
          condition: 'The offset is between U+0600 and its following letter.',
        },
        zeroLimit: {
          label: 'invalid boundary with zero limit',
          condition: 'The offset splits a combining sequence and the limit is zero.',
        },
      },
    },
    invalidOffset: {
      id: 'unit.sliceTranscriptText.invalidOffset',
      title: 'rejects invalid numeric offsets',
      condition: 'The text is a fixed three-character string and the requested limit is valid.',
      expectedResult: 'Throws RangeError.',
      patterns: {
        negative: {
          label: 'negative offset',
          condition: 'The offset is -1.',
        },
        fraction: {
          label: 'fractional offset',
          condition: 'The offset is 0.5.',
        },
        nan: {
          label: 'NaN offset',
          condition: 'The offset is NaN.',
        },
        infinity: {
          label: 'infinite offset',
          condition: 'The offset is positive infinity.',
        },
        negativeInfinity: {
          label: 'negative infinite offset',
          condition: 'The offset is negative infinity.',
        },
        unsafe: {
          label: 'unsafe offset',
          condition: 'The offset exceeds Number.MAX_SAFE_INTEGER.',
        },
        pastEnd: {
          label: 'offset past text end',
          condition: 'The offset is one beyond the text length.',
        },
      },
    },
    invalidLimit: {
      id: 'unit.sliceTranscriptText.invalidLimit',
      title: 'rejects invalid limits even at text end',
      condition: 'The offset equals the length of a fixed text, but the limit is invalid.',
      expectedResult: 'Throws RangeError instead of returning an empty result.',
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
    preservesText: {
      id: 'unit.sliceTranscriptText.preservesText',
      title: 'preserves spaces, normalization, and line breaks',
      condition:
        'The original text contains surrounding spaces, a decomposed accented letter, CRLF, and a later LF.',
      expectedResult:
        'Returns the exact original code units without trimming, normalization, line break conversion, or an ellipsis.',
    },
    successiveSlices: {
      id: 'unit.sliceTranscriptText.successiveSlices',
      title: 'reconstructs the original text from successive offsets',
      condition:
        'A fixed mixed text contains ASCII, a combining sequence, family emoji, a flag, and CRLF; each request takes one grapheme.',
      expectedResult:
        'Matches every independently specified substring and UTF-16 continuation offset; concatenation equals the original text and the final offset is null.',
    },
  },
} as const satisfies CaseSuite
