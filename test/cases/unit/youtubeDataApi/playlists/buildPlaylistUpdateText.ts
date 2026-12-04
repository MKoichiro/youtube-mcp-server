import type { CaseSuite } from '#test/cases/types'

/** Verify how an update represents the original text and each registered translation. */
export const buildPlaylistUpdateTextSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/buildPlaylistUpdateText.test.ts',
  cases: {
    edit: {
      id: 'unit.buildPlaylistUpdateText.edit',
      title: 'prepares the requested text while preserving other fields',
      condition: 'The caller supplies the previously read text and any requested edits.',
      expectedResult:
        'Returns only the writable text with the original keys and whitespace in fields that are kept. Leaves the inputs unchanged.',
      patterns: {
        visibilityOnly: {
          label: 'preserve text during a visibility change',
          condition:
            'No text edit is provided. The map contains a display copy under the default language.',
          expectedResult:
            'Keeps the snippet and the two other languages. Omits the default language entry from the translation map.',
        },
        withoutDefault: {
          label: 'rename without a configured language',
          condition: 'The original has only a title. The replacement title has surrounding spaces.',
          expectedResult:
            'Returns the exact title, with no description, language or translation map.',
        },
        originalText: {
          label: 'explicit original language',
          condition:
            'Both language codes equal the stored default with different letter case. The edit includes a title and a spaces-only description.',
          expectedResult:
            'Updates both original fields, retaining the stored default language spelling and all other translations.',
        },
        clearOriginal: {
          label: 'clear the original description',
          condition: 'An edit with an empty description omits the target language.',
          expectedResult:
            'Keeps the original title and every translation and returns an empty original description.',
        },
        registered: {
          label: 'replace both fields in a registered translation',
          condition:
            'The requested language differs in case from its stored key. Both replacement strings contain whitespace.',
          expectedResult:
            'Changes only the matching translation, preserving the exact strings and the stored key.',
        },
        clearTranslation: {
          label: 'clear a translation with no title',
          condition: 'The requested language already has a description but no title.',
          expectedResult:
            'Keeps the entry without a title, clears its description and preserves the other languages.',
        },
        addTranslation: {
          label: 'add a title without a description',
          condition: 'A playlist with translations receives a title for a new language.',
          expectedResult:
            'Adds exactly the supplied title under the requested key and preserves both other translations.',
        },
        firstTranslation: {
          label: 'set the original language and add the first translation',
          condition:
            'The playlist has no language or translations. The edit provides both language codes, a translated title and an empty description.',
          expectedResult:
            'Sets the original language without inventing an original description. Adds the new translation with its empty description.',
        },
      },
    },
    changeLanguage: {
      id: 'unit.buildPlaylistUpdateText.changeLanguage',
      title: 'sets the original language before applying text edits',
      condition: 'The requested original language is different from the current setting.',
      expectedResult:
        'Returns the exact original and translated fields for the resulting language configuration without modifying the inputs.',
      patterns: {
        setLanguage: {
          label: 'set only the original language',
          condition:
            'The playlist has no default language or translations, and the caller supplies only the new default.',
          expectedResult:
            'Sets the language and keeps the original title with no description or translation map.',
        },
        unregistered: {
          label: 'change to a language without a translation',
          condition: 'Other translations exist, but the requested default language is new.',
          expectedResult:
            'Keeps the original text and the separate translations without creating a translation for the former default.',
        },
        editPrevious: {
          label: 'edit the former original after a switch',
          condition:
            'A registered translation becomes the original, and the same edit clears the description of the former original.',
          expectedResult:
            'Moves the selected translation to the snippet, preserves the stored language spellings and uses the former snippet as the source of the edited translation.',
        },
        supplyOriginalTitle: {
          label: 'supply a missing title to the new original',
          condition:
            'The translation selected as the new original has only a description. The edit targets the new original with a title.',
          expectedResult:
            'Keeps the translated description and exact supplied title and saves the previous original as a translation.',
        },
        explicitOldLanguage: {
          label: 'add a translation after changing to a new language',
          condition:
            'The new original language has no translation. A title in the same edit explicitly targets the old language.',
          expectedResult:
            'Keeps the original text under the new language and creates the requested translation without copying the former description.',
        },
      },
    },
    reject: {
      id: 'unit.buildPlaylistUpdateText.reject',
      title: 'returns a reason before the update can be sent',
      condition:
        'The requested text cannot be assigned to a unique language with the required fields.',
      expectedResult:
        'Returns the specific failure reason and leaves the original and edit unchanged.',
      patterns: {
        noOriginalLanguage: {
          label: 'missing language for the first translation',
          condition:
            'An initial translated title is supplied without a known or requested original language.',
          expectedResult: 'Returns originalLanguageRequired.',
        },
        newWithoutTitle: {
          label: 'new translation with only a description',
          condition: 'A new translation receives an empty description but no title.',
          expectedResult: 'Returns translationTitleRequired.',
        },
        ambiguousTarget: {
          label: 'ambiguous text target',
          condition: 'Two language keys match the text target when case is ignored.',
          expectedResult: 'Returns ambiguousTranslation.',
        },
        ambiguousDestination: {
          label: 'ambiguous new original language',
          condition: 'Two language keys match the requested new original when case is ignored.',
          expectedResult: 'Returns ambiguousTranslation.',
        },
        promotionWithoutTitle: {
          label: 'new original has no title',
          condition:
            'The caller promotes a description-only translation without supplying a title.',
          expectedResult: 'Returns originalTitleRequired.',
        },
        titleForAnotherLanguage: {
          label: 'title supplied to the former original',
          condition:
            'The promoted title is whitespace. The replacement title targets the former original, leaving the new original without a usable title.',
          expectedResult: 'Returns originalTitleRequired.',
        },
        unknownPreviousLanguage: {
          label: 'cannot retain a former original with no language key',
          condition:
            'The function receives a translation to promote but the source has no default language for saving the former original.',
          expectedResult: 'Returns previousLanguageUnknown.',
        },
      },
    },
    roundTrip: {
      id: 'unit.buildPlaylistUpdateText.roundTrip',
      title: 'restores the original language and text after switching twice',
      condition:
        'The original description is absent, the selected translation has an empty description and a third language has only a description.',
      expectedResult:
        'Each switch preserves the keys, text and language spelling. The old display copy is never used as a translation and the initial input is unchanged.',
    },
  },
} as const satisfies CaseSuite
