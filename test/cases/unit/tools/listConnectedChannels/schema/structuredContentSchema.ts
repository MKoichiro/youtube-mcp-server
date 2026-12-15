import type { CaseSuite } from '#test/cases/types'

/** Channel listing results, including partial title lookup failures. */
export const listConnectedChannelsOutputSchemaSuite = {
  testFile: 'test/unit/tools/listConnectedChannels/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listConnectedChannelsOutputSchema.accepted',
      title: 'accepts the final registrations and selection',
      condition: 'The result contains a consistent channel list.',
      expectedResult:
        'The public schema accepts the result and Zod preserves every field and the channel order.',
      patterns: {
        empty: { label: 'no registrations', condition: 'The list is empty and selection is null.' },
        sameTitle: {
          label: 'shared title',
          condition: 'Two different IDs have the same title.',
        },
        missingTitle: {
          label: 'individual title unavailable',
          condition: 'The selected channel has a null title and the result omits the error.',
        },
        partialFailure: {
          label: 'partial failure',
          condition: 'Some titles are available and the result includes a public lookup error.',
        },
      },
    },
    required: {
      id: 'unit.listConnectedChannelsOutputSchema.required',
      title: 'requires selection, the channel list and all nested fields',
      condition:
        'Each required key is removed in turn from the result, its rows and the supplied error.',
      expectedResult: 'The public schema and Zod reject each incomplete result.',
    },
    invalidShape: {
      id: 'unit.listConnectedChannelsOutputSchema.invalidShape',
      title: 'rejects invalid values and extra fields',
      condition: 'A field violates the channel listing format.',
      expectedResult: 'The public schema and Zod reject the result.',
      patterns: {
        nullChannels: { label: 'null list', condition: 'The channel array is null.' },
        invalidSelection: {
          label: 'invalid selection',
          condition: 'The active ID contains a space.',
        },
        clientConfig: {
          label: 'client settings',
          condition: 'The result includes client settings.',
        },
        nullRow: { label: 'null row', condition: 'A row is null.' },
        emptyId: { label: 'empty ID', condition: 'A registered ID is empty.' },
        blankTitle: { label: 'blank title', condition: 'A title consists only of whitespace.' },
        numericTitle: { label: 'numeric title', condition: 'A title is a number.' },
        displayName: { label: 'stored name', condition: 'A row includes the stored display name.' },
        token: { label: 'token', condition: 'A row includes a refresh token.' },
        isActive: { label: 'selection flag', condition: 'A row includes an active flag.' },
        nullError: { label: 'null error', condition: 'The error key has a null value.' },
        fractionalCode: { label: 'fractional code', condition: 'The error code is fractional.' },
        invalidMessage: { label: 'null message', condition: 'The error message is null.' },
        internalError: { label: 'internal cause', condition: 'The error exposes its cause.' },
      },
    },
    inconsistent: {
      id: 'unit.listConnectedChannelsOutputSchema.inconsistent',
      title: 'rejects inconsistent channel listings',
      condition: 'The result violates a rule checked by Zod.',
      expectedResult: 'Zod rejects the result.',
      patterns: {
        duplicate: {
          label: 'duplicate ID',
          condition: 'Two rows share an ID but have different titles.',
        },
        noSelection: {
          label: 'missing selection',
          condition: 'Selection is null despite registered channels.',
        },
        unknownSelection: {
          label: 'unknown selection',
          condition: 'The selected ID is absent from a nonempty list.',
        },
        emptyWithSelection: {
          label: 'empty list with selection',
          condition: 'The empty list names a selected channel.',
        },
        emptyWithError: {
          label: 'empty list with error',
          condition: 'The empty list includes a lookup error.',
        },
        undefinedError: {
          label: 'undefined error',
          condition: 'The error key is present with an undefined value.',
        },
      },
    },
  },
} as const satisfies CaseSuite
