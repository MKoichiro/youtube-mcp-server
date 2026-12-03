import type { CaseSuite } from '#test/cases/types'

/** Describe the public output shape and runtime checks for playlist entry removals. */
export const removeVideosFromPlaylistOutputSchemaSuite = {
  testFile: 'test/unit/tools/removeVideosFromPlaylist/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.removeVideosFromPlaylistOutputSchema.accepted',
      title: 'preserves valid playlist removal results',
      condition: 'The results describe a completed or stopped removal.',
      expectedResult:
        'Both schemas accept the result and runtime parsing preserves the item order and values.',
      patterns: {
        one: { label: 'one removal', condition: 'The only selected entry was removed.' },
        mixed: {
          label: 'continued after a missing entry',
          condition: 'A preflight absence and a 3306 rejection precede a successful removal.',
        },
        allAbsent: { label: 'all absent', condition: 'Every selected entry was already absent.' },
        allMissingAtDeletion: {
          label: 'all failed individually',
          condition: 'Every deletion returned the item-specific error 3306.',
        },
        many: {
          label: '51 entries',
          condition: 'The caller selected more entries than fit in one membership request.',
        },
        opaque: {
          label: 'opaque entry ID',
          condition:
            'The entry ID includes punctuation, internal whitespace, and a Unicode character.',
        },
        beforeFirst: {
          label: 'no deletions sent',
          condition: 'Write access could not be obtained for any entry.',
        },
        beforeNext: {
          label: 'stopped before a later deletion',
          condition:
            'The channel changed after a removal and before the next send. A later entry was already absent.',
        },
        rejected: {
          label: 'rejected before a known absence',
          condition: 'One deletion was refused. Later entries were already absent or left unsent.',
        },
        finalRejected: {
          label: 'final deletion rejected',
          condition: 'The operation stopped on a rejection with no remaining rows.',
        },
        unconfirmed: {
          label: 'uncertain deletion followed by a known absence',
          condition:
            'A sent deletion could not be confirmed. An unsent member and a known absence follow.',
        },
        finalUnconfirmed: {
          label: 'final deletion uncertain',
          condition: 'The last selected entry has an uncertain outcome.',
        },
      },
    },
    invalidShape: {
      id: 'unit.removeVideosFromPlaylistOutputSchema.invalidShape',
      title: 'rejects malformed public removal results',
      condition: 'The result violates the published shape of the body, item, or error.',
      expectedResult: 'The published JSON Schema and runtime output schema both reject the result.',
      patterns: {
        missingPlaylist: {
          label: 'missing playlist',
          condition: 'The result omits the playlist ID.',
        },
        playlistUrl: {
          label: 'playlist URL',
          condition: 'The result contains a playlist URL in the playlistId field.',
        },
        missingItems: { label: 'missing items', condition: 'The result omits its item array.' },
        empty: { label: 'empty items', condition: 'The result contains no entries.' },
        missingReason: {
          label: 'missing stop reason',
          condition: 'The result omits its stop reason.',
        },
        missingId: { label: 'missing entry ID', condition: 'An entry omits its ID.' },
        missingStatus: { label: 'missing status', condition: 'An entry omits its status.' },
        missingError: {
          label: 'missing row error',
          condition: 'A successful entry omits its error field.',
        },
        emptyId: { label: 'empty entry ID', condition: 'An entry has an empty ID.' },
        invalidId: {
          label: 'comma in entry ID',
          condition: 'A returned entry ID contains a comma.',
        },
        unknownStatus: {
          label: 'unknown status',
          condition: 'The result uses a status from a different tool.',
        },
        removedError: { label: 'error on removal', condition: 'A removed entry carries an error.' },
        absentError: {
          label: 'error on absence',
          condition: 'An entry known to be absent carries an error.',
        },
        unsentError: {
          label: 'error on unsent entry',
          condition: 'An unsent entry copies the operation error into the row.',
        },
        failedWithoutError: {
          label: 'rejection without error',
          condition: 'A rejected deletion has a null error.',
        },
        unknownWithoutError: {
          label: 'uncertainty without error',
          condition: 'An unconfirmed deletion has a null error.',
        },
        fractionalCode: {
          label: 'fractional error code',
          condition: 'An error carries a fractional code.',
        },
        missingMessage: {
          label: 'incomplete stop reason',
          condition: 'The stop reason omits its message.',
        },
        extraRoot: {
          label: 'extra result field',
          condition: 'The result exposes a playlist URL as an additional field.',
        },
        extraRow: { label: 'extra row field', condition: 'An entry exposes an internal scope.' },
        extraError: {
          label: 'extra row error field',
          condition: 'A row error exposes an internal cause.',
        },
        extraReason: {
          label: 'extra stop reason field',
          condition: 'The stop reason exposes an internal name.',
        },
      },
    },
    inconsistent: {
      id: 'unit.removeVideosFromPlaylistOutputSchema.inconsistent',
      title: 'rejects inconsistent removal outcomes',
      condition:
        'The rows have valid individual shapes but the result violates the removal contract.',
      expectedResult: 'The runtime schema rejects the result.',
      patterns: {
        duplicate: {
          label: 'duplicate entry ID',
          condition: 'One entry ID appears with two different outcomes.',
        },
        noStopRow: {
          label: 'stop without a stopped entry',
          condition: 'All entries were removed or already absent but the result claims a stop.',
        },
        unsentNoReason: {
          label: 'unsent without a reason',
          condition: 'An unsent entry has no operation-wide stop reason.',
        },
        uncertainNoReason: {
          label: 'uncertainty without a stop',
          condition: 'The final deletion is unconfirmed without a stop reason.',
        },
        rejectionNoReason: {
          label: 'rejection without a stop',
          condition: 'An operation-wide rejection has no stop reason.',
        },
        localStop: {
          label: '3306 as stop reason',
          condition: 'An unsent entry carries an operation-wide stop reason of 3306.',
        },
        uncertainCodeOnUnsent: {
          label: '3304 before sending',
          condition: 'The operation reports an uncertain write although all deletions were unsent.',
        },
        uncertainCodeOnFailure: {
          label: '3304 on a rejection',
          condition: 'A definite rejection shares an uncertainty code with the stop reason.',
        },
        incorrectUncertainty: {
          label: 'wrong code for uncertainty',
          condition: 'The unconfirmed row and stop reason carry the same rejection code.',
        },
        differentCode: {
          label: 'different reason codes',
          condition: 'The rejected row and stop reason have the same message but different codes.',
        },
        differentMessage: {
          label: 'different reason messages',
          condition: 'The unconfirmed row and stop reason share a code but differ in message.',
        },
        removedAfterStop: {
          label: 'removal after a stop',
          condition: 'A removal follows a rejection and a known absence.',
        },
        failedAfterStop: {
          label: 'rejection after a stop',
          condition: 'An individual 3306 failure follows an unsent entry.',
        },
        uncertainAfterStop: {
          label: 'second uncertain deletion',
          condition: 'Two distinct deletions have unconfirmed outcomes.',
        },
      },
    },
  },
} satisfies CaseSuite
