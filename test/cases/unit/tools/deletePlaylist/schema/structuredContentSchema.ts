import type { CaseSuite } from '#test/cases/types'

/** Check the public result of deleting an owned playlist. */
export const deletePlaylistOutputSchemaSuite = {
  testFile: 'test/unit/tools/deletePlaylist/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.deletePlaylistOutputSchema.accepted',
      title: 'preserves valid playlist deletion results',
      condition: 'The result identifies the target playlist.',
      expectedResult:
        'The published JSON Schema accepts the result and parsing preserves all three fields.',
      patterns: {
        deleted: {
          label: 'deleted',
          condition: 'YouTube confirmed deletion of the target playlist.',
        },
        notExecuted: {
          label: 'not executed',
          condition:
            'The owned list did not contain the target, producing code 3305 before dispatch.',
        },
        failed: {
          label: 'refused',
          condition: 'YouTube reported a missing playlist after dispatch, producing code 3305.',
        },
        denied: {
          label: 'write access denied',
          condition: 'Authorization failed with code 3233 before dispatch.',
        },
        quota: {
          label: 'quota exceeded',
          condition: 'The delete request was rejected with quota error 3007.',
        },
        unconfirmed: {
          label: 'unconfirmed',
          condition: 'The write was sent and its outcome could not be confirmed.',
        },
      },
    },
    rejected: {
      id: 'unit.deletePlaylistOutputSchema.rejected',
      title: 'rejects malformed playlist deletion results',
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
        deletedError: {
          label: 'error on success',
          condition: 'A confirmed deletion includes an error object.',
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
          condition: 'An unconfirmed write carries code 3305.',
        },
        missingCode: { label: 'missing code', condition: 'The error only includes a message.' },
        missingMessage: { label: 'missing message', condition: 'The error only includes a code.' },
        fractionalCode: {
          label: 'fractional code',
          condition: 'The rejection code is not an integer.',
        },
        stringCode: { label: 'string code', condition: 'The rejection code is passed as text.' },
        invalidMessage: { label: 'invalid message', condition: 'The error message is null.' },
        unconfirmedExtraKey: {
          label: 'extra uncertainty key',
          condition: 'A result with unknown effect includes a retry field.',
        },
        notExecutedExtraKey: {
          label: 'extra owner key',
          condition: 'The result includes an owner field on a write that was not sent.',
        },
        unconfirmedInternalError: {
          label: 'internal uncertainty field',
          condition: 'The unconfirmed error includes an internal cause.',
        },
        internalError: {
          label: 'internal error field',
          condition: 'The error includes an internal cause.',
        },
      },
    },
  },
} satisfies CaseSuite
