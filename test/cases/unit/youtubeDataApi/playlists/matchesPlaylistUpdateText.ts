import type { CaseSuite } from '#test/cases/types'

/** Verify the text evidence used to confirm a playlist update response. */
export const matchesPlaylistUpdateTextSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/matchesPlaylistUpdateText.test.ts',
  cases: {
    match: {
      id: 'unit.matchesPlaylistUpdateText.match',
      title: 'accepts the full text returned for the update',
      condition: 'The response describes all original and translated text in the submitted update.',
      expectedResult: 'Returns true.',
      patterns: {
        withoutLanguages: {
          label: 'no original language or translations',
          condition: 'No dictionary was sent and the response provides an empty map.',
        },
        withoutDictionary: {
          label: 'omitted dictionary',
          condition: 'An original language is set but no translations were sent or returned.',
        },
        switchedWithoutCopy: {
          label: 'new original and former original translation',
          condition:
            'The Japanese translation is now the original. The old English original and another translation are returned in reverse order with different key casing.',
        },
        switchedWithCopy: {
          label: 'matching original display row',
          condition:
            'The response includes a case-insensitive copy of the new original in the dictionary and unrelated display text in the snippet.',
        },
      },
    },
    mismatch: {
      id: 'unit.matchesPlaylistUpdateText.mismatch',
      title: 'rejects a response which does not account for the submitted language switch',
      condition:
        'The update placed Japanese text in the snippet and the former English original and a French translation in the dictionary.',
      expectedResult: 'Returns false.',
      patterns: {
        oldOriginal: {
          label: 'former original in the snippet',
          condition: 'The response still has the old original language and text in its snippet.',
        },
        displayOnly: {
          label: 'only a display title',
          condition: 'The snippet omits the original title but contains localized display text.',
        },
        missingDefault: {
          label: 'original language deleted',
          condition: 'The returned original text matches but its default language is absent.',
        },
        changedTitle: {
          label: 'original title trimmed',
          condition: 'The returned original title has lost the surrounding spaces.',
        },
        missingPrevious: {
          label: 'former original translation absent',
          condition:
            'The response includes a matching display copy of the new original but omits the former original translation.',
        },
        missingDictionary: {
          label: 'missing translation map',
          condition: 'The response includes only the matching original snippet.',
        },
        extraLanguage: {
          label: 'extra translation',
          condition: 'The response contains every expected entry and one additional language.',
        },
        duplicateTranslation: {
          label: 'duplicate translation',
          condition: 'Two returned language keys map to the same non-default language.',
        },
        duplicateOriginal: {
          label: 'duplicate original row',
          condition: 'The optional copy of the original occurs twice under different casing.',
        },
        staleCopy: {
          label: 'old text in the original display row',
          condition:
            'The snippet is correct but its language row in the dictionary contains the former original text.',
        },
        changedTranslation: {
          label: 'translated description trimmed',
          condition: 'The French description has lost its surrounding whitespace and newline.',
        },
        unexpectedField: {
          label: 'added empty description',
          condition:
            'The response adds an empty description to the English translation and the comparison received no swap information.',
        },
        nullEntry: {
          label: 'null translation',
          condition: 'The required French row is null.',
        },
        invalidField: {
          label: 'non-string description',
          condition: 'The French row has a numeric description.',
        },
      },
    },
    malformed: {
      id: 'unit.matchesPlaylistUpdateText.malformed',
      title: 'rejects an invalid response for original text with no languages',
      condition:
        'Only the original title was sent. An absent or empty translation map would account for the whole update.',
      expectedResult: 'Returns false.',
      patterns: {
        nullResponse: {
          label: 'null body',
          condition: 'The response body is null.',
        },
        arrayMap: {
          label: 'array instead of a map',
          condition:
            'The response contains the expected snippet but represents the empty map as an array.',
        },
        nullMap: {
          label: 'null instead of a map',
          condition: 'The translation dictionary is explicitly null.',
        },
        addedDefault: {
          label: 'unexpected default language',
          condition: 'The response adds a default language to the unchanged original title.',
        },
      },
    },
    duplicateSentLanguage: {
      id: 'unit.matchesPlaylistUpdateText.duplicateSentLanguage',
      title: 'rejects duplicate expected language keys',
      condition:
        'The update expects the same language more than once after ignoring case, but the response returns each language only once.',
      expectedResult: 'Returns false even when both expected entries have identical text.',
      patterns: {
        twoTranslations: {
          label: 'two submitted keys for one translation',
          condition: 'The French translation is sent twice under different casing.',
        },
        originalAndTranslation: {
          label: 'original also submitted as a translation',
          condition:
            'The Japanese language appears as both the original and a submitted translation.',
        },
      },
    },
    swappedDescriptions: {
      id: 'unit.matchesPlaylistUpdateText.swappedDescriptions',
      title:
        'checks blank descriptions when an existing translation trades places with the original',
      condition:
        'Japanese becomes the original, the former English original moves to a translation, and French stays a translation.',
      expectedResult: 'Returns false.',
      patterns: {
        bothMoved: {
          label: 'both moved descriptions and the original display copy',
          condition:
            'The new original and its display copy return empty strings for an omitted description. The former original translation omits its empty description.',
          expectedResult: 'Returns true.',
        },
        withoutDisplayCopy: {
          label: 'optional original display copy absent',
          condition:
            'The new original omits its empty description and the English translation returns an empty string for an omitted key. The dictionary contains only translations.',
          expectedResult: 'Returns true.',
        },
        thirdLanguage: {
          label: 'unchanged translation gains an empty field',
          condition: 'The French translation gains a description key with an empty value.',
        },
        lostNewOriginal: {
          label: 'whitespace in the new original is lost',
          condition:
            'The submitted description contains spaces and a newline. The response returns an empty string.',
        },
        lostFormerOriginal: {
          label: 'former original loses a written description',
          condition: 'The English translation omits its submitted nonempty description.',
        },
        missingFormerOriginal: {
          label: 'former original translation is missing',
          condition: 'The dictionary omits the English row, including its title.',
        },
        staleDisplayTitle: {
          label: 'original display copy has the wrong title',
          condition:
            'The snippet has the expected title, but the Japanese display row has another title.',
        },
        nullDescription: {
          label: 'null description in the new original',
          condition: 'The new original returns a null description for an omitted key.',
        },
      },
    },
    clear: {
      id: 'unit.matchesPlaylistUpdateText.clear',
      title: 'distinguishes an explicit clear from a preserved empty description',
      condition:
        'The requested language and the submitted description determine whether a missing response field can confirm the operation.',
      expectedResult:
        'Without a reported language swap, only the explicitly cleared description may be represented by an omitted key.',
      patterns: {
        noDefault: {
          label: 'clear without any language codes',
          condition: 'An original description was cleared on a playlist with no default language.',
          expectedResult: 'Returns true when the original still has a title.',
        },
        explicitOriginal: {
          label: 'clear the new original explicitly',
          condition:
            'The target equals the new default ignoring case. Both the snippet and its optional language row retain the title but omit the cleared description.',
          expectedResult: 'Returns true.',
        },
        explicitTranslation: {
          label: 'clear the former original translation',
          condition:
            'The former original language is now a translation. Its row retains the submitted title but omits the cleared description.',
          expectedResult:
            'Returns true while the new original still has its submitted empty description.',
        },
        returnedEmpty: {
          label: 'cleared description returned as empty',
          condition: 'The response explicitly returns the submitted empty description.',
          expectedResult: 'Returns true.',
        },
        preservedOriginal: {
          label: 'no text edit',
          condition:
            'A visibility-only request preserved an empty original description but the response omits it.',
          expectedResult: 'Returns false.',
        },
        preservedTranslation: {
          label: 'unselected translation loses its empty field',
          condition:
            'The request cleared the original, but a translation lost the empty description it should have kept.',
          expectedResult: 'Returns false.',
        },
        clearDoesNotCoverOriginal: {
          label: 'translation clear does not cover the original',
          condition:
            'The request cleared a translation. The original description was already empty and is missing in the response.',
          expectedResult: 'Returns false.',
        },
        nullAfterClear: {
          label: 'null after an explicit clear',
          condition: 'The response returns null for the explicitly cleared original description.',
          expectedResult: 'Returns false.',
        },
        emptyEntryAfterClear: {
          label: 'empty entry after a translation clear',
          condition:
            'A translation had only a description. After clearing it, the response includes an empty row without either text field.',
          expectedResult: 'Returns false.',
        },
      },
    },
  },
} as const satisfies CaseSuite
