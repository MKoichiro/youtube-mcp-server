import type { CaseSuite } from '#test/cases/types'

/** 同じ種類の字幕間での言語順位，同順位の扱い，入力の保持を検証する条件． */
export const selectSubtitleCandidateSuite = {
  testFile: 'test/unit/ytDlp/subtitles/selectSubtitleCandidate.test.ts',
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
    ranking: {
      id: 'unit.selectSubtitleCandidate.ranking',
      title: 'selects the candidate with the highest language priority',
      condition: 'The first candidate has the earlier provider tag. The candidate list is frozen.',
      expectedResult: 'Returns the selected original object with its language spelling intact.',
      patterns: {
        exact: {
          label: 'canonical exact match',
          condition: 'Case and surrounding spaces differ and a primary match also exists.',
        },
        primary: {
          label: 'primary match',
          condition: 'Full tags have different regions and scripts but share a primary language.',
        },
        known: {
          label: 'known language',
          condition: 'Neither candidate matches the audio and one candidate has no language.',
        },
        invalidSubtitle: {
          label: 'invalid subtitle language',
          condition: 'One candidate has a malformed language code.',
        },
        noAudio: {
          label: 'missing audio language',
          condition: 'The audio language is absent and both candidates have known languages.',
        },
        invalidAudio: {
          label: 'invalid audio language',
          condition: 'A malformed audio language cannot identify a match.',
        },
        basicTie: {
          label: 'two primary matches',
          condition: 'Two region variants match the same primary language.',
        },
      },
    },
    providerTag: {
      id: 'unit.selectSubtitleCandidate.providerTag',
      title: 'breaks a canonical language tie by provider tag',
      condition:
        'Both candidates have the same canonical language. Their tags sort in the opposite order to their input positions.',
      expectedResult: 'Chooses the earlier provider tag.',
    },
    unknown: {
      id: 'unit.selectSubtitleCandidate.unknown',
      title: 'compares provider tags when both candidate languages are unknown',
      condition:
        'One candidate has a missing language with a tag matching the audio, and the other language is malformed.',
      expectedResult: 'Chooses by provider tag without treating it as a language code.',
    },
    sourceOrder: {
      id: 'unit.selectSubtitleCandidate.sourceOrder',
      title: 'retains the first original candidate in a complete tie',
      condition: 'Two candidates have equal canonical codes and tags but different formats.',
      expectedResult: 'Chooses the first original object in either input order.',
    },
    missingWebVtt: {
      id: 'unit.selectSubtitleCandidate.missingWebVtt',
      title: 'retains the preferred candidate without a WebVTT format',
      condition: 'The best language match has no WebVTT format and another language has a format.',
      expectedResult: 'Returns the language match with its original format list.',
    },
    preferredGroup: {
      id: 'unit.selectSubtitleCandidate.preferredGroup',
      title: 'selects within the group supplied by availability assessment',
      condition:
        'The video has a manual subtitle in another language and an automatic subtitle matching the audio.',
      expectedResult: 'Selects the manual subtitle from the preferred group.',
    },
    empty: {
      id: 'unit.selectSubtitleCandidate.empty',
      title: 'rejects an empty candidate list',
      condition: 'No candidates are supplied.',
      expectedResult: 'Throws a RangeError.',
    },
  },
} as const satisfies CaseSuite
