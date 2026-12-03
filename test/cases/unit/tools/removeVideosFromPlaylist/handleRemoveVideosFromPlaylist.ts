import type { CaseSuite } from '#test/cases/types'

/** Check ownership, membership, ordered deletion and failures in the removal handler. */
export const handleRemoveVideosFromPlaylistSuite = {
  testFile: 'test/unit/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist.test.ts',
  cases: {
    ordered: {
      id: 'unit.handleRemoveVideosFromPlaylist.ordered',
      title: 'removes distinct matching entries in input order',
      condition:
        'A playlist URL selects three distinct entries and repeats the first. The membership result lists two matches in reverse order.',
      expectedResult:
        'Obtains write authorization once, then checks ownership and all entries on the same channel. Only the two matches are removed, one at a time and in first-occurrence order. The absent entry keeps its position.',
    },
    invalidDestination: {
      id: 'unit.handleRemoveVideosFromPlaylist.invalidDestination',
      title: 'rejects an invalid playlist before authorization',
      condition: 'The playlist string is not a supported ID or URL.',
      expectedResult: 'Returns error 2007 without a body or any dependency calls.',
    },
    preparationFailure: {
      id: 'unit.handleRemoveVideosFromPlaylist.preparationFailure',
      title: 'stops before removal when preparation fails',
      condition: 'The input contains a repeated entry and two distinct IDs.',
      expectedResult:
        'Returns the original error with its public details as the stop reason. Each distinct entry is notExecuted. No removal is attempted.',
      patterns: {
        authorization: {
          label: 'write access denied',
          condition: 'The channel provider returns an authorization failure.',
        },
        ownership: {
          label: 'ownership check failed',
          condition: 'The destination check returns an error.',
        },
        membership: {
          label: 'membership lookup failed',
          condition: 'The membership lookup fails without a complete set.',
        },
      },
    },
    allAbsent: {
      id: 'unit.handleRemoveVideosFromPlaylist.allAbsent',
      title: 'completes without deleting when every selected entry is absent',
      condition: 'The complete membership lookup returns an empty set.',
      expectedResult:
        'Returns a notFound row for each distinct ID, a null stop reason and no removal calls.',
    },
    continued: {
      id: 'unit.handleRemoveVideosFromPlaylist.continued',
      title: 'continues after a missing item at deletion time',
      condition: 'The first deletion is rejected with the item-specific error 3306.',
      expectedResult:
        'Returns both rows in input order with a null stop reason. Each matching ID was attempted once.',
      patterns: {
        nextRemoved: {
          label: 'later entry removed',
          condition: 'The second entry is removed successfully.',
        },
        allFailed: {
          label: 'every entry missing at deletion',
          condition: 'The second deletion also returns the item-specific rejection.',
        },
      },
    },
    stopped: {
      id: 'unit.handleRemoveVideosFromPlaylist.stopped',
      title: 'preserves confirmed rows when removal stops',
      condition:
        'An entry is removed and another fails individually before a third entry stops the operation.',
      expectedResult:
        'Retains the original error and its public stop reason. Confirmed rows keep their outcomes, known absences stay notFound and later members stay notExecuted. No later deletion is attempted.',
      patterns: {
        rejected: {
          label: 'definite rejection',
          condition: 'The third deletion is explicitly rejected by YouTube.',
        },
        uncertain: {
          label: 'uncertain write',
          condition: 'The third deletion was sent but its outcome is unknown.',
        },
        unsent: {
          label: 'channel changed before dispatch',
          condition: 'The active channel changed before sending the third deletion.',
        },
        final: {
          label: 'final write uncertain',
          condition: 'The uncertain deletion is the last input.',
        },
      },
    },
    cancelled: {
      id: 'unit.handleRemoveVideosFromPlaylist.cancelled',
      title: 'propagates the original cancellation reason',
      condition: 'The request is cancelled at a boundary between removal stages.',
      expectedResult:
        'Rejects with the original reason and starts no subsequent dependency or deletion.',
      patterns: {
        before: {
          label: 'before authorization',
          condition: 'The signal is aborted before handler entry.',
        },
        authorization: {
          label: 'during authorization',
          condition: 'Authorization resolves after the signal is aborted.',
        },
        ownership: {
          label: 'during ownership check',
          condition: 'Ownership confirmation resolves after the signal is aborted.',
        },
        membership: {
          label: 'during membership lookup',
          condition: 'The membership result arrives after the signal is aborted.',
        },
        removal: {
          label: 'during the first removal',
          condition: 'The first removal resolves after the signal is aborted.',
        },
      },
    },
    unexpected: {
      id: 'unit.handleRemoveVideosFromPlaylist.unexpected',
      title: 'propagates unexpected dependency exceptions',
      condition: 'A dependency rejects with an unexpected exception.',
      expectedResult: 'Rejects with the same exception and attempts no later deletion.',
      patterns: {
        authorization: {
          label: 'authorization',
          condition: 'The channel provider throws.',
        },
        ownership: {
          label: 'ownership check',
          condition: 'The ownership check throws.',
        },
        membership: {
          label: 'membership lookup',
          condition: 'The membership lookup throws.',
        },
        removal: {
          label: 'first removal',
          condition: 'The first removal throws.',
        },
      },
    },
  },
} as const satisfies CaseSuite
