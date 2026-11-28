import type { CaseSuite } from '#test/cases/types'

/** Identify subtitle type and language from auto-generated subtitle URLs. */
export const classifyAutomaticCaptionUrlSuite = {
  testFile: 'test/unit/ytDlp/subtitles/classifyAutomaticCaptionUrl.test.ts',
  cases: {
    original: {
      id: 'unit.classifyAutomaticCaptionUrl.original',
      title: 'recognizes an original automatic caption',
      condition: 'The YouTube timedtext URL has kind=asr and no translation target.',
      expectedResult: 'Returns the source language when available and null otherwise.',
      patterns: {
        language: {
          label: 'region-qualified language',
          condition: 'The lang value is en-US.',
        },
        noLanguage: {
          label: 'absent language',
          condition: 'The lang key is absent.',
        },
        emptyLanguage: {
          label: 'empty language',
          condition: 'The lang value is empty.',
        },
      },
    },
    translated: {
      id: 'unit.classifyAutomaticCaptionUrl.translated',
      title: 'recognizes a translation target',
      condition: 'The YouTube timedtext URL has a nonempty translation target.',
      expectedResult: 'Returns translated even when the source uses automatic captions.',
      patterns: {
        asr: {
          label: 'automatic source',
          condition: 'The URL specifies both kind=asr and the target language.',
        },
        noKind: {
          label: 'unspecified source kind',
          condition: 'Only the target language is present.',
        },
      },
    },
    unidentified: {
      id: 'unit.classifyAutomaticCaptionUrl.unidentified',
      title: 'keeps ambiguous source information unknown',
      condition: 'The URL points to YouTube timedtext.',
      expectedResult: 'Returns unknown.',
      patterns: {
        noKind: {
          label: 'absent kind',
          condition: 'The URL provides only the source language.',
        },
        otherKind: {
          label: 'another caption kind',
          condition: 'The URL names a caption kind other than asr.',
        },
        emptyTarget: {
          label: 'empty target',
          condition: 'An asr URL contains a translation target key with an empty value.',
        },
      },
    },
    otherUrl: {
      id: 'unit.classifyAutomaticCaptionUrl.otherUrl',
      title: 'rejects unsupported locations and unavailable URLs',
      condition: 'The input does not identify the expected HTTPS timedtext endpoint.',
      expectedResult: 'Returns unknown without throwing.',
      patterns: {
        host: {
          label: 'other host',
          condition: 'Another host uses the same path and query.',
        },
        scheme: {
          label: 'other scheme',
          condition: 'The URL uses HTTP.',
        },
        port: {
          label: 'other port',
          condition: 'The HTTPS origin uses a nonstandard port.',
        },
        path: {
          label: 'manifest path',
          condition: 'A different path carries an automatic caption query.',
        },
        malformed: {
          label: 'invalid URL',
          condition: 'The text cannot be parsed as an absolute URL.',
        },
        relative: {
          label: 'relative URL',
          condition: 'The URL provides a path and query without an origin.',
        },
        empty: {
          label: 'empty string',
          condition: 'The field is empty.',
        },
        null: {
          label: 'null value',
          condition: 'The field is explicitly null.',
        },
        omitted: {
          label: 'missing value',
          condition: 'The field is absent.',
        },
      },
    },
  },
} as const satisfies CaseSuite
