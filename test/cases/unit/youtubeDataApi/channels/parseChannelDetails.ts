import type { CaseSuite } from '#test/cases/types'

/** Page identity, field selection and per-row validation for channel details. */
export const parseChannelDetailsSuite = {
  testFile: 'test/unit/youtubeDataApi/channels/parseChannelDetails.test.ts',
  cases: {
    order: {
      id: 'unit.parseChannelDetails.order',
      title: 'matches only returned IDs',
      condition: 'A complete page lists two requested channels in reverse order and omits a third.',
      expectedResult:
        'Rows retain their own fields, icon sizes and unknown dimensions. The missing ID has no row.',
    },
    empty: {
      id: 'unit.parseChannelDetails.empty',
      title: 'distinguishes a complete no-match response',
      condition: 'A public lookup finds no matches.',
      expectedResult: 'The ID map is empty and a handle yields a successful null.',
      patterns: {
        explicit: {
          label: 'empty array',
          condition: 'The response contains an empty items array.',
        },
        omitted: {
          label: 'explicit zero',
          condition: 'The response omits items and reports zero.',
        },
      },
    },
    page: {
      id: 'unit.parseChannelDetails.page',
      title: 'rejects an ambiguous batch before display validation',
      condition: 'A batch of IDs receives an inconsistent response.',
      expectedResult: 'The entire lookup fails with 3006 and no row data.',
      patterns: {
        missing: {
          label: 'missing items',
          condition: 'The response omits both items and the total.',
        },
        positive: {
          label: 'missing rows',
          condition: 'The total is positive without items.',
        },
        nullRows: {
          label: 'null items',
          condition: 'The items value is null.',
        },
        unknown: {
          label: 'unknown ID',
          condition: 'A row contains an ID outside the requested batch.',
        },
        duplicate: {
          label: 'duplicate ID',
          condition: 'An ID occurs twice, with invalid text on one row.',
        },
        noId: {
          label: 'missing ID',
          condition: 'A row cannot be identified.',
        },
        wrongId: {
          label: 'invalid ID',
          condition: 'A row has a numeric ID.',
        },
        more: {
          label: 'next page',
          condition: 'A next token is present.',
        },
        prev: {
          label: 'previous page',
          condition: 'A previous token is present.',
        },
        mismatch: {
          label: 'wrong total',
          condition: 'The reported total contradicts the items.',
        },
        negative: {
          label: 'negative total',
          condition: 'The total is negative.',
        },
      },
    },
    row: {
      id: 'unit.parseChannelDetails.row',
      title: 'isolates malformed display data',
      condition: 'One requested ID is valid but its row contains invalid display data.',
      expectedResult:
        'The affected ID has error 3006, its peer succeeds and the same malformed row fails a handle request.',
      patterns: {
        title: {
          label: 'title',
          condition: 'The title is a number.',
        },
        published: {
          label: 'timestamp',
          condition: 'The date lacks an offset.',
        },
        thumbnail: {
          label: 'dimensions',
          condition: 'A thumbnail has a negative width.',
        },
        count: {
          label: 'numeric count',
          condition: 'The count is a number.',
        },
        range: {
          label: 'count overflow',
          condition: 'The count exceeds the unsigned 64-bit range.',
        },
        language: {
          label: 'translation',
          condition: 'A translated description is a number.',
        },
        topic: {
          label: 'topic list',
          condition: 'A topic is not a string.',
        },
        status: {
          label: 'audience',
          condition: 'The audience flag is a string.',
        },
      },
    },
    ignored: {
      id: 'unit.parseChannelDetails.ignored',
      title: 'discards unsolicited fields',
      condition: 'The response includes malformed values outside the selected fields.',
      expectedResult: 'Public parsing ignores them, retains the title and drops unrelated values.',
    },
    handle: {
      id: 'unit.parseChannelDetails.handle',
      title: 'uses the row verified by the handle lookup',
      condition: 'A valid handle response includes a title, language and translated text.',
      expectedResult: 'One lookup gives both the ID and the original and translated values.',
    },
    mine: {
      id: 'unit.parseChannelDetails.mine',
      title: 'checks the selected identity first',
      condition: 'A mine response has ambiguous ownership or malformed fields.',
      expectedResult: 'The failure has no data and identifies the correct error class.',
      patterns: {
        zero: {
          label: 'no channel',
          condition: 'The response is empty.',
          expectedResult: 'The owner is unconfirmed (3205).',
        },
        multiple: {
          label: 'multiple channels',
          condition: 'There are two items.',
          expectedResult: 'The owner is unconfirmed (3205).',
        },
        wrong: {
          label: 'ID mismatch',
          condition: 'Another channel has a malformed title.',
          expectedResult: 'Identity mismatch takes precedence (3211).',
        },
        field: {
          label: 'invalid owner field',
          condition: 'The selected channel has a malformed private value.',
          expectedResult: 'Invalid owner data fails with 3006.',
        },
      },
    },
  },
} as const satisfies CaseSuite
