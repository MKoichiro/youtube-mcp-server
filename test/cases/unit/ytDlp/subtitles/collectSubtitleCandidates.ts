import type { CaseSuite } from '#test/cases/types'

/** Classify subtitle candidates, unresolved entries and exclusions by tag. */
export const collectSubtitleCandidatesSuite = {
  testFile: 'test/unit/ytDlp/subtitles/collectSubtitleCandidates.test.ts',
  cases: {
    absence: {
      id: 'unit.collectSubtitleCandidates.absence',
      title: 'preserves the difference between absent and empty subtitle lists',
      condition: 'A subtitle list may be missing from a valid response.',
      expectedResult:
        'Returns undefined for a missing list and an empty group for a present empty list.',
      patterns: {
        bothMissing: {
          label: 'both absent',
          condition: 'Neither list is present.',
        },
        manualEmpty: {
          label: 'empty manual list',
          condition: 'Only an empty manual list is present.',
        },
        automaticEmpty: {
          label: 'empty automatic list',
          condition: 'Only an empty automatic list is present.',
        },
      },
    },
    groups: {
      id: 'unit.collectSubtitleCandidates.groups',
      title: 'preserves candidate groups and provider order',
      condition:
        'Both manual and automatic lists contain an English candidate and the French manual tag occurs first.',
      expectedResult:
        'Returns both English candidates under their respective categories and preserves the manual tag order.',
    },
    mixedFormats: {
      id: 'unit.collectSubtitleCandidates.mixedFormats',
      title: 'keeps only eligible WebVTT formats from a mixed automatic tag',
      condition:
        'A tag combines multiple original WebVTT variants, an original SRT, a translated WebVTT and an unclassified format.',
      expectedResult:
        'Returns one candidate with its source language and only the original WebVTT formats in provider order.',
    },
    excluded: {
      id: 'unit.collectSubtitleCandidates.excluded',
      title: 'omits live chat and tags containing only translations',
      condition: 'Both lists contain live chat and a translated format.',
      expectedResult: 'Neither tag appears among candidates or unresolved tags.',
    },
    noVtt: {
      id: 'unit.collectSubtitleCandidates.noVtt',
      title: 'retains original candidates without a downloadable WebVTT format',
      condition:
        'Both lists have SRT formats. Only the manual list has a WebVTT format with a null URL.',
      expectedResult:
        'Both tracks have empty download arrays. Only the manual track lacks a URL, while the automatic track lacks a supported format.',
    },
    downloadSources: {
      id: 'unit.collectSubtitleCandidates.downloadSources',
      title: 'counts only confirmed WebVTT formats and preserves every usable URL in order',
      condition:
        'An uploader translation has mixed URLs. A second manual track lacks a URL. Automatic formats include an original SRT, a translation and entries without URLs.',
      expectedResult:
        'Preserves the Japanese translation and both usable formats. Distinguishes missing URL, unsupported original format and unresolved automatic tag.',
    },
    unknownLanguage: {
      id: 'unit.collectSubtitleCandidates.unknownLanguage',
      title: 'keeps an unknown source language even when the tag resembles a language',
      condition:
        'Manual and automatic candidates have usable formats but their URLs do not identify the source language.',
      expectedResult: 'Retains both candidates with null languages and unchanged provider tags.',
    },
    normalizedLanguages: {
      id: 'unit.collectSubtitleCandidates.normalizedLanguages',
      title: 'combines source language evidence from the formats under one provider tag',
      condition: 'The manual and automatic lists each have one tag with two original WebVTT URLs.',
      expectedResult:
        'Keeps one candidate per list with the canonical language and both formats in provider order.',
      patterns: {
        capitalization: {
          label: 'different capitalization',
          condition: 'The language codes are EN-us and en-US.',
        },
        alias: {
          label: 'language alias',
          condition: 'The language codes are iw and he, both identifying Hebrew.',
        },
        knownAndUnknown: {
          label: 'known and unknown',
          condition: 'One format has an invalid language code and the other identifies Japanese.',
        },
        unknownOnly: {
          label: 'only unknown codes',
          condition: 'One format has an invalid language code and the other reports und.',
          expectedResult: 'Keeps one candidate per list with a null language and both formats.',
        },
      },
    },
    unresolved: {
      id: 'unit.collectSubtitleCandidates.unresolved',
      title: 'preserves tags whose eligibility is unknown',
      condition:
        'The lists contain empty format arrays, incomplete URLs, and translated formats mixed with an unclassified format.',
      expectedResult: 'Preserves unresolved tag order in each group without creating candidates.',
    },
    conflictingRegions: {
      id: 'unit.collectSubtitleCandidates.conflictingRegions',
      title: 'reports different regional variants under one tag as unresolved',
      condition: 'The original WebVTT and SRT identify US English and British English.',
      expectedResult:
        'Marks the tag unresolved in both lists even though the base language matches.',
    },
    conflicting: {
      id: 'unit.collectSubtitleCandidates.conflicting',
      title: 'reports a tag with inconsistent source languages as unresolved',
      condition:
        'An eligible WebVTT and an eligible SRT from the same tag identify different languages.',
      expectedResult: 'Marks the tag unresolved in each category.',
    },
  },
} as const satisfies CaseSuite
