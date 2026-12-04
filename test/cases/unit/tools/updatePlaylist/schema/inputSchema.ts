import type { CaseSuite } from '#test/cases/types'

/** Check the runtime, advertised and TypeScript contracts for playlist edits. */
export const updatePlaylistInputSchemaSuite = {
  testFile: 'test/unit/tools/updatePlaylist/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.updatePlaylistInputSchema.accepted',
      title: 'preserves the reference and the specified edits',
      condition: 'The request contains a playlist and at least one valid edit.',
      expectedResult:
        'Returns the supplied keys and exact values, including empty strings and whitespace.',
      patterns: {
        rename: {
          label: 'rename',
          condition: 'Only a new title with surrounding spaces is supplied.',
        },
        clear: {
          label: 'clear description',
          condition: 'An empty description explicitly clears it.',
        },
        spaces: {
          label: 'spaces in description',
          condition: 'A description consists of three spaces.',
        },
        multiline: {
          label: 'multiline description',
          condition: 'The description contains spaces and a line break.',
        },
        private: { label: 'private visibility', condition: 'Only private visibility is supplied.' },
        unlisted: {
          label: 'unlisted visibility',
          condition: 'Only unlisted visibility is supplied.',
        },
        public: { label: 'public visibility', condition: 'Only public visibility is supplied.' },
        combined: {
          label: 'combined edits',
          condition:
            'The request uses a playlist URL and supplies both language tags, title, description and visibility.',
        },
      },
    },
    noEdits: {
      id: 'unit.updatePlaylistInputSchema.noEdits',
      title: 'requires an edit in addition to the playlist reference',
      condition: 'The request has only a playlist ID.',
      expectedResult: 'A root issue names the four fields that count as edits.',
    },
    rejected: {
      id: 'unit.updatePlaylistInputSchema.rejected',
      title: 'rejects the complete request when a field is invalid',
      condition: 'A required, optional or unknown field violates the input contract.',
      expectedResult: 'Validation fails even when another edit is valid.',
      patterns: {
        missingPlaylist: {
          label: 'missing playlist',
          condition: 'The reference is omitted while a title is supplied.',
        },
        invalidPlaylist: {
          label: 'null playlist',
          condition: 'The reference is null while a title is supplied.',
        },
        emptyTitle: {
          label: 'empty title',
          condition: 'The title is empty while visibility is valid.',
        },
        blankTitle: {
          label: 'blank title',
          condition: 'The title contains only spaces and a tab.',
        },
        nullTitle: {
          label: 'null title',
          condition: 'The title is null while visibility is valid.',
        },
        nullDescription: {
          label: 'null description',
          condition: 'The description is null while a title is supplied.',
        },
        nullVisibility: {
          label: 'null visibility',
          condition: 'Visibility is null while a title is supplied.',
        },
        undefinedTitle: {
          label: 'undefined title',
          condition: 'A title key explicitly holds undefined.',
        },
        undefinedDescription: {
          label: 'undefined description',
          condition: 'A description key explicitly holds undefined.',
        },
        undefinedVisibility: {
          label: 'undefined visibility',
          condition: 'A visibility key explicitly holds undefined.',
        },
        numericDescription: {
          label: 'numeric description',
          condition: 'The description is a number.',
        },
        unknownVisibility: {
          label: 'unknown visibility',
          condition: 'Visibility is outside the supported values.',
        },
        unknownKey: {
          label: 'unknown key',
          condition: 'The request contains an extra key alongside a valid edit.',
        },
      },
    },
    fieldCombinations: {
      id: 'unit.updatePlaylistInputSchema.fieldCombinations',
      title: 'agrees on every combination of the five optional fields',
      condition:
        'The playlist reference appears with each of the 32 subsets of well-formed optional fields.',
      expectedResult:
        'Both the published and runtime schemas require an edit other than targetLanguage. Parsing preserves the supplied fields and values.',
    },
    invalidLanguage: {
      id: 'unit.updatePlaylistInputSchema.invalidLanguage',
      title: 'rejects an invalid language alongside a valid edit',
      condition:
        'A valid title is supplied with an empty, malformed, padded or non-string language value, including explicit undefined.',
      expectedResult:
        'Runtime validation fails at the supplied key. The published schema also rejects null and numeric values.',
      patterns: {
        original: {
          label: 'original language',
          condition: 'The value is supplied in originalLanguage.',
        },
        target: { label: 'target language', condition: 'The value is supplied in targetLanguage.' },
      },
    },
    publicSchema: {
      id: 'unit.updatePlaylistInputSchema.publicSchema',
      title: 'publishes the required reference and the four alternative edit fields',
      condition: 'The schema is exported as input JSON Schema for the MCP client.',
      expectedResult:
        'Only the six declared keys are allowed. The playlist and at least one of title, description, privacyStatus or originalLanguage are required. Visibility has no default.',
    },
    parsedType: {
      id: 'unit.updatePlaylistInputSchema.parsedType',
      title: 'requires an edit in the parsed TypeScript type',
      condition: 'The parsed type and handler input type are checked at compile time.',
      expectedResult:
        'Each edit alone and combined edits are accepted. A missing reference, a missing edit and invalid edit types are rejected.',
    },
  },
} satisfies CaseSuite
