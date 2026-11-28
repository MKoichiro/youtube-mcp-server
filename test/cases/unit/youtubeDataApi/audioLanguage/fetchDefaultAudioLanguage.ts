import type { CaseSuite } from '#test/cases/types'

/** Check partial responses for the default audio language, network errors and cancellation. */
export const fetchDefaultAudioLanguageSuite = {
  testFile: 'test/unit/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage.test.ts',
  cases: {
    request: {
      id: 'unit.fetchDefaultAudioLanguage.request',
      title: 'reads the default audio language for the requested ID',
      condition:
        'The partial response contains both a title language and a padded audio language with a region.',
      expectedResult:
        'Uses the requested ID, the partial response selector, the request signal and the SDK options. Returns the trimmed audio language.',
    },
    missing: {
      id: 'unit.fetchDefaultAudioLanguage.missing',
      title: 'returns null when a successful response supplies no audio language',
      condition: 'The response contains a valid items array.',
      expectedResult: 'Returns a successful null result.',
      patterns: {
        video: {
          label: 'missing video',
          condition: 'The items array is empty.',
        },
        snippet: {
          label: 'missing snippet',
          condition: 'The item consists of its ID.',
        },
        nullSnippet: {
          label: 'null snippet',
          condition: 'The snippet is explicitly null.',
        },
        field: {
          label: 'title language only',
          condition: 'Only the title language is supplied.',
        },
        nullField: {
          label: 'null audio language',
          condition: 'The audio language is null.',
        },
        blank: {
          label: 'blank audio language',
          condition: 'The audio language contains only spaces.',
        },
      },
    },
    invalid: {
      id: 'unit.fetchDefaultAudioLanguage.invalid',
      title: 'reports the failing field in an invalid partial response',
      condition: 'The shared request returns a successful JSON response.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID with the field path.',
      patterns: {
        items: {
          label: 'missing items',
          condition: 'The response omits items.',
        },
        itemsType: {
          label: 'invalid items',
          condition: 'The items field is null.',
        },
        id: {
          label: 'different video ID',
          condition: 'The single item belongs to another video.',
        },
        missingId: {
          label: 'missing video ID',
          condition: 'An item supplies a language without its ID.',
        },
        duplicate: {
          label: 'duplicate video',
          condition: 'Two items contain the requested ID.',
        },
        snippet: {
          label: 'invalid snippet',
          condition: 'The item has a numeric snippet.',
        },
        language: {
          label: 'invalid language',
          condition: 'The audio language has a numeric value.',
        },
      },
    },
    failure: {
      id: 'unit.fetchDefaultAudioLanguage.failure',
      title: 'preserves the request failure',
      condition: 'The shared API request returns a network failure.',
      expectedResult: 'Returns the original failure result.',
    },
    abort: {
      id: 'unit.fetchDefaultAudioLanguage.abort',
      title: 'prioritizes cancellation after a request completes',
      condition: 'The signal aborts as the shared request resolves to a failure.',
      expectedResult: 'Rejects with the original request reason.',
    },
  },
} as const satisfies CaseSuite
