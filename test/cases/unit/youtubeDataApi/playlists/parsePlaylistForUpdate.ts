import type { CaseSuite } from '#test/cases/types'

/** Validate the original playlist values and resource tag used for a conditional update. */
export const parsePlaylistForUpdateSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/parsePlaylistForUpdate.test.ts',
  cases: {
    originalValues: {
      id: 'unit.parsePlaylistForUpdate.originalValues',
      title: 'preserves original text and the resource tag',
      condition:
        'The list has its own tag, translated display values and a status part that was not requested.',
      expectedResult:
        'Keeps the resource tag, original title, description and default language, and omits translations and status.',
    },
    description: {
      id: 'unit.parsePlaylistForUpdate.description',
      title: 'preserves the presence and contents of the description',
      condition: 'The requested playlist has no default language.',
      expectedResult: 'Returns the original snippet with exactly the supplied keys and strings.',
      patterns: {
        missing: {
          label: 'missing description',
          condition: 'The description key is absent.',
        },
        empty: {
          label: 'empty description',
          condition: 'The description is explicitly empty.',
        },
        spaces: {
          label: 'spaces in description',
          condition: 'The description contains only spaces.',
        },
      },
    },
    status: {
      id: 'unit.parsePlaylistForUpdate.status',
      title: 'reads only the requested podcast setting',
      condition:
        'The request includes the status part, and the response also contains the current visibility.',
      expectedResult:
        'Returns the original snippet and the status object with only the supplied podcast setting.',
      patterns: {
        missingPodcast: {
          label: 'omitted setting',
          condition: 'The podcast setting is absent.',
        },
        enabled: {
          label: 'enabled podcast',
          condition: 'The podcast setting is enabled.',
        },
        disabled: {
          label: 'disabled podcast',
          condition: 'The podcast setting is disabled.',
        },
        unspecified: {
          label: 'unspecified podcast',
          condition: 'The podcast setting is explicitly unspecified.',
        },
      },
    },
    empty: {
      id: 'unit.parsePlaylistForUpdate.empty',
      title: 'accepts a valid empty page',
      condition: 'The response has an empty items array.',
      expectedResult: 'Returns a successful result containing null.',
      patterns: {
        snippet: {
          label: 'snippet only',
          condition: 'Only the snippet part was requested.',
        },
        withStatus: {
          label: 'with status',
          condition: 'The status part was requested as well.',
        },
      },
    },
    strongTag: {
      id: 'unit.parsePlaylistForUpdate.strongTag',
      title: 'returns a quoted strong entity tag',
      condition: 'The resource tag is valid and can identify a specific revision.',
      expectedResult:
        'Returns the tag ready for an If-Match header, without changing its opaque bytes.',
      patterns: {
        bare: {
          label: 'bare tag',
          condition: 'The tag is supplied without quotes.',
        },
        quoted: {
          label: 'quoted tag',
          condition: 'The tag already has one pair of quotes.',
        },
        quotedStar: {
          label: 'quoted star',
          condition: 'A star is enclosed in quotes.',
        },
        quotedWeakPrefix: {
          label: 'quoted prefix',
          condition: 'The opaque string contains a weakness marker inside quotes.',
        },
        emptyQuoted: {
          label: 'quoted empty tag',
          condition: 'The strong tag consists of two quotes.',
        },
        validBytes: {
          label: 'permitted bytes',
          condition: 'The tag includes punctuation and an allowed non-ASCII byte.',
        },
      },
    },
    badTag: {
      id: 'unit.parsePlaylistForUpdate.badTag',
      title: 'rejects an unusable resource tag',
      condition: 'The list has a valid tag of its own.',
      expectedResult:
        'Fails with code 3006 at the resource tag and does not fall back to the list tag.',
      patterns: {
        missing: {
          label: 'missing tag',
          condition: 'The resource tag is absent.',
        },
        nullTag: {
          label: 'null tag',
          condition: 'The resource tag is null.',
        },
        numeric: {
          label: 'numeric tag',
          condition: 'The resource tag is a number.',
        },
        empty: {
          label: 'empty string',
          condition: 'The resource tag is an empty unquoted string.',
        },
        weak: {
          label: 'weak validator',
          condition: 'The tag starts with the weakness marker.',
        },
        wildcard: {
          label: 'wildcard',
          condition: 'The tag is an unquoted asterisk.',
        },
        multiple: {
          label: 'multiple tags',
          condition: 'The value contains two quoted tags.',
        },
        partial: {
          label: 'unmatched quote',
          condition: 'The tag has only an opening quote.',
        },
        space: {
          label: 'embedded space',
          condition: 'The tag contains an unquoted space.',
        },
        newline: {
          label: 'line break',
          condition: 'The tag contains a carriage return and a newline.',
        },
        outsideByte: {
          label: 'character outside the byte range',
          condition: 'The tag contains a character above the allowed byte range.',
        },
      },
    },
    invalidResponse: {
      id: 'unit.parsePlaylistForUpdate.invalidResponse',
      title: 'rejects a malformed or different resource',
      condition: 'The caller requested a single playlist by its normalized ID.',
      expectedResult: 'Returns code 3006 and the path of the invalid value.',
      patterns: {
        missingItems: {
          label: 'missing array',
          condition: 'The items key is absent.',
        },
        nullItems: {
          label: 'null array',
          condition: 'The items key is null.',
        },
        multiple: {
          label: 'multiple items',
          condition: 'The response contains two copies of the same playlist.',
        },
        differentId: {
          label: 'different ID',
          condition: 'The only playlist has a different ID.',
        },
        missingTitle: {
          label: 'missing original title',
          condition: 'Only a localized display title is available.',
        },
        blankTitle: {
          label: 'blank title',
          condition: 'The title consists entirely of whitespace.',
        },
        nullDescription: {
          label: 'null description',
          condition: 'The description is explicitly null.',
        },
        numericLanguage: {
          label: 'numeric language',
          condition: 'The default language is a number.',
        },
        nullLanguage: {
          label: 'null language',
          condition: 'The default language is explicitly null.',
        },
      },
    },
    badStatus: {
      id: 'unit.parsePlaylistForUpdate.badStatus',
      title: 'rejects unreadable status for a visibility change',
      condition: 'The caller requested the status part before changing visibility.',
      expectedResult: 'Returns code 3006 at the missing or invalid field.',
      patterns: {
        missing: {
          label: 'missing status',
          condition: 'The status part is absent.',
        },
        nullStatus: {
          label: 'null status',
          condition: 'The status part is null.',
        },
        nullPodcast: {
          label: 'null podcast setting',
          condition: 'The podcast setting is null.',
        },
        unknownPodcast: {
          label: 'unknown podcast setting',
          condition: 'The podcast setting uses an unexpected string.',
        },
      },
    },
  },
} as const satisfies CaseSuite
