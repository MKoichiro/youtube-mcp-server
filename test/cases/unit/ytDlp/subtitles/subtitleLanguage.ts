import type { CaseSuite } from '#test/cases/types'

/** Validate canonical subtitle language tags and the base language used for ranking. */
export const subtitleLanguageSuite = {
  testFile: 'test/unit/ytDlp/subtitles/subtitleLanguage.test.ts',
  cases: {
    normalizedLanguage: {
      id: 'unit.selectSubtitleCandidate.normalizedLanguage',
      title: 'returns the canonical subtitle language or null',
      condition: 'A subtitle candidate supplies a language value for the result.',
      expectedResult: 'Returns the full canonical language tag, or null for an unknown language.',
      patterns: {
        canonical: {
          label: 'full canonical language',
          condition: 'The tag has mixed case, script, region, and surrounding spaces.',
        },
        missing: { label: 'missing', condition: 'The language is null.' },
        malformed: { label: 'malformed', condition: 'The tag has an invalid separator.' },
        undetermined: { label: 'undetermined', condition: 'The tag specifies no known language.' },
      },
    },
    languageParts: {
      id: 'unit.subtitleLanguage.languageParts',
      title: 'reads the full language tag and its primary language',
      condition: 'A source language is supplied for comparison.',
      expectedResult: 'Returns both canonical parts, or null when the language is unknown.',
      patterns: {
        mixedCase: { label: 'mixed case', condition: 'The language and region use mixed case.' },
        otherRegion: {
          label: 'another English region',
          condition: 'The tag has a different region but the same primary language.',
        },
        script: { label: 'script and region', condition: 'The tag includes a script and region.' },
        unknownRegion: {
          label: 'region without known language',
          condition: 'The tag specifies a region with an undetermined language.',
        },
        blank: { label: 'blank', condition: 'The language consists of spaces only.' },
      },
    },
  },
} as const satisfies CaseSuite
