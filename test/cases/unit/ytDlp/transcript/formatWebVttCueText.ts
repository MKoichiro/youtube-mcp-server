import type { CaseSuite } from '#test/cases/types'

/** Check WebVTT text fidelity and conversion of voices, ruby annotations and character references. */
export const formatWebVttCueTextSuite = {
  testFile: 'test/unit/ytDlp/transcript/formatWebVttCueText.test.ts',
  cases: {
    plain: {
      title: 'preserves plain cue text without rewriting it',
      condition: 'The input has no WebVTT markup or character references.',
      expectedResult: 'Returns the input unchanged.',
      patterns: {
        empty: {
          label: 'empty body',
          condition: 'The body is an empty string.',
        },
        speech: {
          label: 'speech and sound descriptions',
          condition:
            'The body contains speech repetition, a spelling error, and sound descriptions.',
        },
        whitespace: {
          label: 'spaces and line breaks',
          condition: 'The body contains outer spaces, tabs, blank lines, and a no-break space.',
        },
      },
      id: 'unit.formatWebVttCueText.plain',
    },
    decorations: {
      title: 'removes display markup while retaining its text',
      condition: 'Known WebVTT spans decorate the cue text.',
      expectedResult: 'Returns all contained text in its original order without display markup.',
      patterns: {
        bold: {
          label: 'bold span',
          condition: 'The body contains a bold span.',
        },
        nested: {
          label: 'nested decorations',
          condition: 'Bold, italic, and underline spans are nested.',
        },
        classes: {
          label: 'color classes',
          condition: 'Class spans specify foreground and background colors.',
        },
        language: {
          label: 'language span',
          condition: 'A language annotation surrounds text.',
        },
      },
      id: 'unit.formatWebVttCueText.decorations',
    },
    characterReferences: {
      title: 'decodes character references exactly once after recognizing markup',
      condition: 'Text contains named or numeric HTML character references.',
      expectedResult:
        'Returns the decoded characters without interpreting them as markup or decoding them again.',
      patterns: {
        named: {
          label: 'named characters',
          condition: 'Ampersand and quotation references occur in ordinary text.',
        },
        escapedTag: {
          label: 'escaped markup',
          condition: 'Escaped angle brackets describe a tag in speech.',
        },
        decimal: {
          label: 'decimal references',
          condition: 'Decimal references represent an emoji and angle brackets.',
        },
        hexadecimal: {
          label: 'hexadecimal references',
          condition: 'Hexadecimal references represent an emoji and an ampersand.',
        },
        doubleNamed: {
          label: 'escaped named reference',
          condition: 'An escaped ampersand is followed by a reference name.',
        },
        doubleNumeric: {
          label: 'escaped numeric reference',
          condition: 'An escaped ampersand is followed by a numeric reference.',
        },
        unknown: {
          label: 'unknown reference',
          condition: 'An unknown named reference occurs beside an ordinary ampersand.',
        },
        replacement: {
          label: 'invalid code points',
          condition: 'Numeric references identify null, a surrogate, and a value beyond Unicode.',
        },
      },
      id: 'unit.formatWebVttCueText.characterReferences',
    },
    internalTimes: {
      title: 'removes internal timing tags while preserving surrounding text',
      condition: 'Valid internal timing tags occur in the body.',
      expectedResult:
        'Returns the surrounding text and line breaks without the internal timing tags.',
      patterns: {
        one: {
          label: 'one timing tag',
          condition: 'One internal timestamp appears between two text fragments.',
        },
        several: {
          label: 'timed words',
          condition: 'Several timestamps and class spans mark individual words.',
        },
      },
      id: 'unit.formatWebVttCueText.internalTimes',
    },
    voice: {
      title: 'retains voice annotations as speaker labels',
      condition: 'The body contains voice spans.',
      expectedResult:
        'Prefixes each named span with the decoded speaker name and a colon followed by a space.',
      patterns: {
        normal: {
          label: 'named speaker',
          condition: 'One voice span contains a speaker name.',
        },
        omittedEnd: {
          label: 'omitted end tag',
          condition: 'The voice span remains open at the end of the cue.',
        },
        classes: {
          label: 'voice classes',
          condition: 'The voice tag contains class names before its annotation.',
        },
        several: {
          label: 'speaker changes',
          condition: 'Two named voice spans are separated by a line break.',
        },
        references: {
          label: 'references in names',
          condition: 'The annotation contains named and numeric character references.',
        },
        once: {
          label: 'escaped name reference',
          condition: 'The annotation contains an escaped character reference.',
        },
      },
      id: 'unit.formatWebVttCueText.voice',
    },
    voiceWhitespace: {
      title: 'normalizes ASCII speaker whitespace without changing other spaces or the body',
      condition: 'A speaker annotation contains whitespace.',
      expectedResult:
        'Collapses and trims only ASCII whitespace in the name and preserves the body.',
      patterns: {
        ascii: {
          label: 'ASCII whitespace',
          condition: 'Space, tab, line feed, and form feed occur around and within the name.',
        },
        references: {
          label: 'referenced ASCII whitespace',
          condition: 'Character references produce tabs and line feeds in the name.',
        },
        noBreak: {
          label: 'no-break spaces',
          condition: 'No-break spaces occur at the name edges and inside it.',
        },
        narrow: {
          label: 'narrow no-break spaces',
          condition: 'Narrow no-break spaces occur at the name edges and inside it.',
        },
        onlyNoBreak: {
          label: 'no-break-only name',
          condition: 'The name consists of one no-break space.',
        },
      },
      id: 'unit.formatWebVttCueText.voiceWhitespace',
    },
    emptyVoice: {
      title: 'does not add a label for an empty speaker annotation',
      condition: 'A voice span has no meaningful ASCII speaker name.',
      expectedResult: 'Returns the speech without adding a colon or a space.',
      patterns: {
        absent: {
          label: 'missing annotation',
          condition: 'No annotation is present.',
        },
        spaces: {
          label: 'ASCII spaces only',
          condition: 'The annotation contains only ASCII whitespace.',
        },
      },
      id: 'unit.formatWebVttCueText.emptyVoice',
    },
    ruby: {
      title: 'preserves ruby readings in parentheses',
      condition: 'The body contains ruby text and readings.',
      expectedResult: 'Returns base text followed by its reading in full-width parentheses.',
      patterns: {
        complete: {
          label: 'complete ruby',
          condition: 'The base and reading have explicit closing tags.',
        },
        omittedReadingEnd: {
          label: 'omitted reading end tag',
          condition: 'The ruby closes while its reading is still open.',
        },
        endOfCue: {
          label: 'open reading at end',
          condition: 'The cue ends while ruby and reading spans are still open.',
        },
        styledReading: {
          label: 'styled reading',
          condition: 'Display markup surrounds the reading text.',
        },
        severalPairs: {
          label: 'multiple base and reading pairs',
          condition: 'One ruby contains two base and reading pairs.',
        },
        nestedBase: {
          label: 'nested ruby in a base',
          condition: 'A ruby base contains another ruby with its own reading.',
        },
        nestedReading: {
          label: 'nested ruby in a reading',
          condition: 'A reading contains another ruby with its own reading.',
        },
        references: {
          label: 'references in ruby',
          condition: 'Base and reading text contain character references.',
        },
      },
      id: 'unit.formatWebVttCueText.ruby',
    },
    outsideReading: {
      title: 'keeps text from a reading tag outside a direct ruby parent',
      condition: 'A reading tag is not directly inside a ruby span.',
      expectedResult: 'Keeps the reading text without adding ruby parentheses.',
      patterns: {
        noRuby: {
          label: 'no ruby parent',
          condition: 'A reading tag appears at the root.',
        },
        decoratedParent: {
          label: 'intervening decoration',
          condition: 'A bold span separates the ruby parent from the reading.',
        },
      },
      id: 'unit.formatWebVttCueText.outsideReading',
    },
    unknownTags: {
      title: 'ignores unknown markup without discarding its text or known spans',
      condition: 'Unknown tags occur around text or supported ruby markup.',
      expectedResult: 'Retains the enclosed text and formats supported spans normally.',
      patterns: {
        wrapper: {
          label: 'unknown wrapper',
          condition: 'An unknown opening and closing tag surround text.',
        },
        ruby: {
          label: 'ruby inside unknown wrapper',
          condition: 'An unknown wrapper surrounds a complete ruby.',
        },
        uppercase: {
          label: 'case-sensitive tag names',
          condition: 'An uppercase voice tag surrounds speech.',
        },
      },
      id: 'unit.formatWebVttCueText.unknownTags',
    },
    mismatchedEnd: {
      title: 'does not close a reading for an unrelated end tag',
      condition: 'An unrelated closing tag appears inside a ruby reading.',
      expectedResult:
        'Keeps the reading open until its own end tag and preserves the intervening text.',
      id: 'unit.formatWebVttCueText.mismatchedEnd',
    },
    tagAtEnd: {
      title: 'handles an unterminated tag at the end of the cue',
      condition: 'A final tag has no closing angle bracket.',
      expectedResult:
        'Keeps earlier speech and processes the final tag according to WebVTT end-of-input handling.',
      patterns: {
        opening: {
          label: 'opening display tag',
          condition: 'A display tag begins after speech and is cut off at end of input.',
        },
        closing: {
          label: 'closing reading tag',
          condition: 'A ruby reading end tag is cut off at end of input.',
        },
      },
      id: 'unit.formatWebVttCueText.tagAtEnd',
    },
    repeatedLines: {
      title: 'keeps redisplayed lines and repeated words',
      condition: 'The body repeats the same line and a word.',
      expectedResult: 'Returns every repetition without deleting or combining it.',
      id: 'unit.formatWebVttCueText.repeatedLines',
    },
    isolatedCalls: {
      title: 'keeps formatting state separate for each cue',
      condition:
        'A call with open voice and ruby spans is followed by a plain cue and the same formatted cue.',
      expectedResult:
        'Returns the plain cue unchanged and the same formatted result on both repeated calls.',
      id: 'unit.formatWebVttCueText.isolatedCalls',
    },
  },
} as const satisfies CaseSuite
