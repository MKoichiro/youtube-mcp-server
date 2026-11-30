import type { CaseSuite } from '#test/cases/types'

/** Describe the public shape and runtime consistency checks for playlist addition results. */
export const addVideosToPlaylistOutputSchemaSuite = {
  testFile: 'test/unit/tools/addVideosToPlaylist/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.addVideosToPlaylistOutputSchema.accepted',
      title: 'preserves a valid playlist addition result',
      condition: 'The result describes a completed or stopped addition in input order.',
      expectedResult:
        'Both schemas accept the output and parsing preserves the original item sequence and values.',
      patterns: {
        added: {
          label: 'one addition',
          condition: 'One video was added and YouTube returned a playlist item ID.',
        },
        ten: {
          label: 'ten additions',
          condition: 'The input contains ten occurrences of the same video.',
        },
        mixed: {
          label: 'a failed video between duplicates',
          condition: 'The same video was added on both sides of an invalid input.',
        },
        allFailed: {
          label: 'all videos failed individually',
          condition: 'Every input failed individually and the operation ran to completion.',
        },
        finalRejected: {
          label: 'the last insert was rejected',
          condition: 'The final insert was rejected for a reason affecting the playlist.',
        },
        rejectedBeforeEnd: {
          label: 'a rejection before the last input',
          condition: 'A playlist-wide rejection leaves the remaining input unsent.',
        },
        unconfirmed: {
          label: 'an uncertain insert',
          condition: 'An insert with an unknown result precedes unsent inputs.',
        },
        finalUnconfirmed: {
          label: 'an uncertain final insert',
          condition: 'No unsent items follow the final unconfirmed insert.',
        },
        beforeFirst: {
          label: 'before the first insert',
          condition: 'The destination check prevented every insert.',
        },
        beforeNext: {
          label: 'before the next insert',
          condition:
            'A video-specific failure precedes a different error detected before the next insert.',
        },
      },
    },
    invalidShape: {
      id: 'unit.addVideosToPlaylistOutputSchema.invalidShape',
      title: 'rejects invalid public result fields',
      condition: 'A required field, value type, item count, or status-specific value is invalid.',
      expectedResult: 'Both the published JSON Schema and Zod reject the result.',
      patterns: {
        missingPlaylistId: {
          label: 'missing playlist ID',
          condition: 'The result omits the destination ID.',
        },
        missingUrl: {
          label: 'missing playlist URL',
          condition: 'The result omits the destination URL.',
        },
        invalidPlaylistId: {
          label: 'malformed playlist ID',
          condition: 'The destination ID contains a space.',
        },
        missingItems: { label: 'missing item list', condition: 'The result omits its item list.' },
        missingReason: {
          label: 'missing stop reason',
          condition: 'The result omits the stop reason field.',
        },
        empty: { label: 'empty item list', condition: 'There are no item results.' },
        eleven: {
          label: 'eleven items',
          condition: 'The list has more items than a single request permits.',
        },
        unknownStatus: {
          label: 'unknown status',
          condition: 'The item uses an unrecognized status.',
        },
        missingInput: {
          label: 'missing original reference',
          condition: 'The item omits its original video reference.',
        },
        missingItemId: {
          label: 'missing playlist item ID field',
          condition: 'An unsent item omits the playlist item ID key.',
        },
        missingItemError: {
          label: 'missing error field',
          condition: 'An added item omits its error key.',
        },
        noStatus: {
          label: 'missing status',
          condition: 'An item contains only the other three fields.',
        },
        emptyItemId: {
          label: 'empty playlist item ID',
          condition: 'The successful insert has an empty item ID.',
        },
        addedError: {
          label: 'error on success',
          condition: 'The successful insert carries an error.',
        },
        failedId: {
          label: 'playlist item ID on rejection',
          condition: 'A rejected insert carries a playlist item ID.',
        },
        failedNoError: {
          label: 'missing rejection details',
          condition: 'A rejected insert has a null error.',
        },
        unconfirmedId: {
          label: 'item ID after an uncertain insert',
          condition: 'An uncertain insert carries a playlist item ID.',
        },
        unconfirmedNoError: {
          label: 'missing uncertainty details',
          condition: 'An uncertain insert has a null error.',
        },
        unsentError: {
          label: 'error on an unsent item',
          condition: 'An unsent row has its own error.',
        },
        unsentId: {
          label: 'item ID on an unsent item',
          condition: 'An unsent row claims a playlist item ID.',
        },
        internalRoot: {
          label: 'private result field',
          condition: 'The result includes an upstream response.',
        },
        internalItem: {
          label: 'private item field',
          condition: 'The item includes an internal scope.',
        },
        internalError: {
          label: 'private row error field',
          condition: 'The row error includes an upstream cause.',
        },
        internalReason: {
          label: 'private stop reason field',
          condition: 'The operation error includes its internal name.',
        },
        missingErrorCode: {
          label: 'missing error code',
          condition: 'The row error contains only its message.',
        },
        missingErrorMessage: {
          label: 'missing error message',
          condition: 'The operation error contains only its code.',
        },
        fractionalCode: {
          label: 'fractional error code',
          condition: 'The error code is not an integer.',
        },
      },
    },
    inconsistent: {
      id: 'unit.addVideosToPlaylistOutputSchema.inconsistent',
      title: 'rejects inconsistent destinations and processing outcomes',
      condition: 'Each field is well formed but the values disagree across fields or rows.',
      expectedResult: 'Runtime output validation rejects the result.',
      patterns: {
        differentPlaylist: {
          label: 'URL for another playlist',
          condition: 'The URL identifies a different playlist.',
        },
        extraUrlParameter: {
          label: 'extra URL parameter',
          condition: 'The URL includes an extra query parameter.',
        },
        missingUncertainReason: {
          label: 'unconfirmed without a stop',
          condition: 'An unconfirmed insert has no stop reason.',
        },
        missingUnsentReason: {
          label: 'unsent without a stop',
          condition: 'An unsent row has no stop reason.',
        },
        afterUnsent: {
          label: 'added after an unsent item',
          condition: 'An added item follows the first unsent row.',
        },
        afterUnconfirmed: {
          label: 'rejected after an uncertain insert',
          condition: 'A rejection follows an insert whose outcome was uncertain.',
        },
        twiceUnconfirmed: {
          label: 'two uncertain inserts',
          condition: 'Two uncertain inserts are reported.',
        },
        addedLast: {
          label: 'final success with a stop',
          condition: 'A successful final row is accompanied by an operation error.',
        },
        wrongCode: {
          label: 'wrong final rejection code',
          condition:
            'The final rejection and the stop reason have different codes but matching messages.',
        },
        wrongMessage: {
          label: 'wrong uncertainty message',
          condition:
            'The uncertain insert and the stop reason have matching codes but different messages.',
        },
      },
    },
  },
} satisfies CaseSuite
