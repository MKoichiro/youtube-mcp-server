import type { CaseSuite } from '#test/cases/types'

/** Compare explicit language components without inferring missing ones. */
export const matchSubtitleLanguageSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/matchSubtitleLanguage.test.ts',
  cases: {
    match: {
      id: 'unit.matchSubtitleLanguage.match',
      title: 'matches a compatible subtitle language',
      condition: 'The two canonical tags share a primary language.',
      expectedResult: 'Accepts the subtitle.',
      patterns: {
        exact: {
          label: 'exact tag',
          condition: 'The two plain tags are identical.',
        },
        language: {
          label: 'language only',
          condition: 'Only the subtitle specifies a region.',
        },
        region: {
          label: 'region',
          condition: 'Only the subtitle adds a script.',
        },
        script: {
          label: 'script',
          condition: 'Only the subtitle adds a region.',
        },
        both: {
          label: 'script and region',
          condition: 'The subtitle has both requested components.',
        },
        variant: {
          label: 'exact variant',
          condition: 'Both specify the same spelling convention.',
        },
        extra: {
          label: 'additional variant',
          condition: 'Only the subtitle specifies a spelling convention.',
        },
        extension: {
          label: 'exact extension',
          condition: 'Both tags include the same extension.',
        },
      },
    },
    mismatch: {
      id: 'unit.matchSubtitleLanguage.mismatch',
      title: 'rejects a subtitle missing a requested component',
      condition: 'The subtitle cannot establish a match.',
      expectedResult: 'Returns false without inferring a region or script.',
      patterns: {
        unknown: {
          label: 'unknown language',
          condition: 'The subtitle language is unknown.',
        },
        other: {
          label: 'other language',
          condition: 'The primary languages differ.',
        },
        region: {
          label: 'region missing',
          condition: 'Only the preference specifies a region.',
        },
        otherRegion: {
          label: 'region differs',
          condition: 'The regions differ.',
        },
        script: {
          label: 'script missing',
          condition: 'The region alone does not confirm the requested script.',
        },
        otherScript: {
          label: 'script differs',
          condition: 'The writing systems differ.',
        },
        noRegion: {
          label: 'script only',
          condition: 'Both components are required but the region is absent.',
        },
        noScript: {
          label: 'region only',
          condition: 'Both components are required but the script is absent.',
        },
        variant: {
          label: 'variant missing',
          condition: 'Only the preference specifies a spelling convention.',
        },
        extension: {
          label: 'different extension',
          condition: 'The extension values differ.',
        },
      },
    },
  },
} as const satisfies CaseSuite
