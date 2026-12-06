import type { CaseSuite } from '#test/cases/types'

/** Check the public result of moving one entry within an owned playlist. */
export const movePlaylistItemOutputSchemaSuite = {
  testFile: 'test/unit/tools/movePlaylistItem/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.movePlaylistItemOutputSchema.accepted',
      title: 'preserves a valid move result',
      condition: 'The result identifies the playlist and the exact entry.',
      expectedResult:
        'The published JSON Schema accepts the result and parsing preserves its keys and values.',
      patterns: {
        first: {
          label: 'first position',
          condition: 'YouTube confirmed the move to position one.',
        },
        opaqueId: {
          label: 'exact opaque ID',
          condition: 'The selected entry ID contains internal whitespace, Unicode and punctuation.',
        },
        lastSafe: {
          label: 'largest safe position',
          condition: 'The confirmed position is the largest safe integer.',
        },
        notExecuted: {
          label: 'stopped before dispatch',
          condition: 'The playlist could not be confirmed before dispatch.',
        },
        outOfRange: {
          label: 'out of range before dispatch',
          condition: 'The requested position exceeds the confirmed item count.',
        },
        failed: {
          label: 'move rejection',
          condition: 'YouTube rejected the move with a move-specific reason.',
        },
        quota: {
          label: 'quota rejection',
          condition: 'YouTube explicitly rejected the request because its quota was exhausted.',
        },
        unconfirmed: {
          label: 'unknown outcome',
          condition: 'The write was sent but its resulting position could not be verified.',
        },
      },
    },
    rejected: {
      id: 'unit.movePlaylistItemOutputSchema.rejected',
      title: 'rejects a malformed move result',
      condition: 'The target, confirmed position or error violates the public move contract.',
      expectedResult: 'The published JSON Schema and runtime validation reject the result.',
      patterns: {
        missingPlaylist: {
          label: 'missing playlist ID',
          condition: 'The entry is known but its playlist ID is absent.',
        },
        playlistUrl: { label: 'playlist URL', condition: 'The target is still a playlist URL.' },
        missingItem: {
          label: 'missing entry ID',
          condition: 'The result has no playlist item ID.',
        },
        emptyItem: { label: 'empty entry ID', condition: 'The entry ID is an empty string.' },
        joinedItems: {
          label: 'joined entry IDs',
          condition: 'Two entry IDs are joined by a comma.',
        },
        paddedItem: {
          label: 'padded entry ID',
          condition: 'The entry ID has surrounding whitespace.',
        },
        missingStatus: { label: 'missing status', condition: 'The result omits the move status.' },
        unknownStatus: {
          label: 'unknown status',
          condition: 'The status describes a different write operation.',
        },
        missingError: {
          label: 'missing error key',
          condition: 'A confirmed move omits its error key.',
        },
        privateField: {
          label: 'extra result field',
          condition: 'A result exposes an internal video ID.',
        },
        movedError: {
          label: 'error on success',
          condition: 'A confirmed move includes a rejection.',
        },
        missingPosition: {
          label: 'missing confirmed position',
          condition: 'A confirmed move has no position key.',
        },
        zero: {
          label: 'zero position',
          condition: 'The result exposes a zero-based API position.',
        },
        fraction: {
          label: 'fractional position',
          condition: 'The position is a positive fraction.',
        },
        unsafe: {
          label: 'unsafe position',
          condition: 'The position exceeds the largest safe integer.',
        },
        stringPosition: {
          label: 'string position',
          condition: 'The position is a numeric string.',
        },
        nullPosition: {
          label: 'null confirmed position',
          condition: 'The confirmed position is null.',
        },
        notExecutedPosition: {
          label: 'position before dispatch',
          condition: 'The check stopped the move before it could confirm a position.',
        },
        failedPosition: {
          label: 'position on rejection',
          condition: 'The rejected move includes the requested position.',
        },
        unconfirmedPosition: {
          label: 'position on unknown outcome',
          condition: 'An unconfirmed move includes the requested position.',
        },
        unconfirmedNullPosition: {
          label: 'null position on unknown outcome',
          condition: 'An unconfirmed move includes an explicitly null position.',
        },
        notExecutedNull: {
          label: 'missing preflight error',
          condition: 'A move stopped before dispatch returns a null error.',
        },
        failedNull: {
          label: 'missing rejection',
          condition: 'A rejected move returns a null error.',
        },
        unconfirmedNull: {
          label: 'missing uncertainty error',
          condition: 'An unconfirmed move returns a null error.',
        },
        notExecutedUnknown: {
          label: 'uncertainty before dispatch',
          condition: 'A move stopped before dispatch carries code 3304.',
        },
        notExecutedRejected: {
          label: 'rejection before dispatch',
          condition: 'A move stopped before dispatch carries code 3310.',
        },
        failedTarget: {
          label: 'target validation code after dispatch',
          condition: 'A rejected write carries preflight code 3311.',
        },
        failedUnknown: {
          label: 'uncertainty on rejection',
          condition: 'A definite rejection carries code 3304.',
        },
        unconfirmedRejected: {
          label: 'rejection on unknown outcome',
          condition: 'An unconfirmed result carries code 3310.',
        },
        missingCode: {
          label: 'missing error code',
          condition: 'A public error contains only its message.',
        },
        missingMessage: {
          label: 'missing error message',
          condition: 'A public error contains only its code.',
        },
        fractionalCode: {
          label: 'fractional error code',
          condition: 'A rejected move carries a fractional code.',
        },
        invalidMessage: {
          label: 'invalid error message',
          condition: 'The uncertainty message is null.',
        },
        privateErrorField: {
          label: 'extra error field',
          condition: 'A public error exposes an internal cause.',
        },
      },
    },
    parsedType: {
      id: 'unit.movePlaylistItemOutputSchema.parsedType',
      title: 'narrows the confirmed position and public error by move status',
      condition: 'TypeScript checks the parsed result type.',
      expectedResult:
        'Each result exposes the target IDs. Only a confirmed move has a numeric position and null error. An unconfirmed move has literal code 3304.',
    },
  },
} satisfies CaseSuite
