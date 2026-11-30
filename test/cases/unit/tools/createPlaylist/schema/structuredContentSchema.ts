import type { CaseSuite } from '#test/cases/types'

/** Check the public result of creating a playlist. */
export const createPlaylistOutputSchemaSuite = {
  testFile: 'test/unit/tools/createPlaylist/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.createPlaylistOutputSchema.accepted',
      title: 'preserves valid creation results',
      condition: 'The server returns a playlist creation result.',
      expectedResult: 'The public schema accepts the result and parsing preserves all four fields.',
      patterns: {
        created: {
          label: 'created',
          condition: 'A valid ID and its canonical URL identify the new playlist.',
        },
        failed: { label: 'refused', condition: 'YouTube rejected the creation request.' },
        notExecuted: {
          label: 'not executed',
          condition: 'The channel check failed before the write.',
        },
        unconfirmed: {
          label: 'unconfirmed',
          condition: 'The server cannot confirm a dispatched write.',
        },
      },
    },
    rejected: {
      id: 'unit.createPlaylistOutputSchema.rejected',
      title: 'rejects malformed creation results',
      condition: 'The server supplies fields inconsistent with the public output contract.',
      expectedResult: 'The public schema and runtime validation reject the result.',
      patterns: {
        missingStatus: { label: 'missing status', condition: 'The result omits status.' },
        missingId: { label: 'missing ID', condition: 'The result omits playlistId.' },
        missingUrl: { label: 'missing URL', condition: 'The result omits playlistUrl.' },
        missingError: { label: 'missing error', condition: 'The result omits error.' },
        unknownStatus: {
          label: 'unknown status',
          condition: 'The status belongs to a different operation.',
        },
        unknownKey: {
          label: 'private field',
          condition: 'The result contains the upstream response.',
        },
        invalidId: { label: 'invalid ID', condition: 'The playlist ID contains a space.' },
        emptyId: {
          label: 'empty ID',
          condition: 'An empty string is supplied as the playlist ID.',
        },
        createdNullId: { label: 'null created ID', condition: 'The ID is null after creation.' },
        createdNullUrl: { label: 'null created URL', condition: 'The URL is null after creation.' },
        createdError: {
          label: 'created with error',
          condition: 'A created result also reports an error.',
        },
        failedId: { label: 'refusal with ID', condition: 'A failed result contains an ID.' },
        unconfirmedUrl: {
          label: 'unconfirmed with URL',
          condition: 'An unconfirmed result contains a URL.',
        },
        notExecutedNullError: {
          label: 'no reason before dispatch',
          condition: 'A result stopped before dispatch has a null error.',
        },
        missingCode: {
          label: 'missing code',
          condition: 'The public error omits its numeric code.',
        },
        missingMessage: {
          label: 'missing message',
          condition: 'The public error omits its message.',
        },
        nonInteger: { label: 'fractional code', condition: 'The public error code is a fraction.' },
        invalidMessage: {
          label: 'invalid message',
          condition: 'The public error has a numeric message.',
        },
        internalError: {
          label: 'internal error details',
          condition: 'The error includes a private cause.',
        },
      },
    },
    invalidUrl: {
      id: 'unit.createPlaylistOutputSchema.invalidUrl',
      title: 'requires the canonical URL for the returned ID',
      condition: 'The created result contains a string URL that does not match its playlist ID.',
      expectedResult:
        'Runtime validation rejects the result and identifies playlistUrl as the invalid field.',
      patterns: {
        differentId: { label: 'different ID', condition: 'The URL points to another playlist.' },
        extraParameter: {
          label: 'extra parameter',
          condition: 'The URL contains an additional query parameter.',
        },
        wrongOrigin: { label: 'wrong origin', condition: 'The URL uses another origin.' },
      },
    },
  },
} satisfies CaseSuite
