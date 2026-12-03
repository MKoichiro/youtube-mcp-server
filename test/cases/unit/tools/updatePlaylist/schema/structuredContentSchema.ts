import type { CaseSuite } from '#test/cases/types'

/** Check the public result of updating an owned playlist. */
export const updatePlaylistOutputSchemaSuite = {
  testFile: 'test/unit/tools/updatePlaylist/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.updatePlaylistOutputSchema.accepted',
      title: 'preserves valid playlist update results',
      condition: 'The result identifies the target playlist.',
      expectedResult:
        'The published JSON Schema accepts the result and parsing preserves all three fields.',
      patterns: {
        updated: { label: 'updated', condition: 'YouTube confirmed the submitted update.' },
        notExecuted: {
          label: 'not executed',
          condition: 'The settings lookup found no playlist before dispatch.',
        },
        failed: { label: 'refused', condition: 'YouTube rejected a stale revision.' },
        unconfirmed: {
          label: 'unconfirmed',
          condition: 'The write was sent and its outcome could not be confirmed.',
        },
      },
    },
    rejected: {
      id: 'unit.updatePlaylistOutputSchema.rejected',
      title: 'rejects malformed playlist update results',
      condition: 'The result contains an invalid target, field or outcome.',
      expectedResult: 'The published JSON Schema and runtime validation reject the result.',
      patterns: {
        missingId: { label: 'missing target ID', condition: 'The result omits the target ID.' },
        missingStatus: { label: 'missing status', condition: 'The result omits the outcome.' },
        missingError: {
          label: 'missing error',
          condition: 'The successful result omits the error key.',
        },
        nullId: {
          label: 'null target ID',
          condition: 'A failed result loses its known target ID.',
        },
        emptyId: { label: 'empty target ID', condition: 'The target ID is empty.' },
        url: {
          label: 'URL in place of ID',
          condition: 'The result contains the submitted URL instead of the normalized ID.',
        },
        unknownStatus: {
          label: 'unknown status',
          condition: 'The server reports the status of a different operation.',
        },
        extraKey: {
          label: 'extra result key',
          condition: 'The result contains an additional field.',
        },
        updatedError: {
          label: 'error on success',
          condition: 'A confirmed update includes an error object.',
        },
        notExecutedNull: {
          label: 'missing preflight error',
          condition: 'A write stopped before dispatch has a null error.',
        },
        failedNull: { label: 'missing rejection', condition: 'A rejected write has a null error.' },
        unconfirmedNull: {
          label: 'missing uncertainty error',
          condition: 'A write with an unknown outcome has a null error.',
        },
        failedUnconfirmedCode: {
          label: 'unconfirmed code on rejection',
          condition: 'A definite rejection carries code 3304.',
        },
        notExecutedUnconfirmedCode: {
          label: 'unconfirmed code before dispatch',
          condition: 'A write that was never sent carries code 3304.',
        },
        unconfirmedRejectionCode: {
          label: 'rejection code on unknown outcome',
          condition: 'An unconfirmed write carries code 3308.',
        },
        missingCode: { label: 'missing code', condition: 'The error only includes a message.' },
        missingMessage: { label: 'missing message', condition: 'The error only includes a code.' },
        fractionalCode: {
          label: 'fractional code',
          condition: 'The rejection code is not an integer.',
        },
        invalidMessage: { label: 'invalid message', condition: 'The error message is null.' },
        internalError: {
          label: 'internal error field',
          condition: 'The error includes an internal cause.',
        },
      },
    },
  },
} satisfies CaseSuite
