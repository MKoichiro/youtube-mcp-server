import type { CaseSuite } from '#test/cases/types'

/** Verify which playlists the selected channel may manage. */
export const confirmOwnedPlaylistTargetSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/confirmOwnedPlaylistTarget.test.ts',
  cases: {
    reserved: {
      id: 'unit.confirmOwnedPlaylistTarget.reserved',
      title: 'rejects a reserved playlist before any lookup',
      condition: 'The input identifies a reserved playlist.',
      expectedResult:
        'Returns the reserved-playlist reason and public message at info level (3305) with zero lookups.',
      patterns: {
        later: { label: 'Watch later', condition: 'The input is WL.' },
        history: { label: 'watch history', condition: 'The input is HL.' },
      },
    },
    owned: {
      id: 'unit.confirmOwnedPlaylistTarget.owned',
      title: 'allows a playlist found in the owned list',
      condition: 'The ownership search finds the normalized target ID.',
      expectedResult:
        'Searches once with the supplied OAuth client and signal, returns success with no value, and skips the Liked videos lookup.',
    },
    missing: {
      id: 'unit.confirmOwnedPlaylistTarget.missing',
      title: 'requires a match in the owned list',
      condition: 'The search returns false after reaching the final page.',
      expectedResult:
        'Returns the not-found-in-owned-list reason and public message at info level (3305) after one ownership search and zero Liked videos lookups.',
      patterns: {
        other: {
          label: 'another playlist',
          condition: 'The target is a regular playlist outside the owned list.',
        },
        liked: {
          label: 'Liked videos',
          condition: 'The requested ID is the Liked videos playlist of the selected channel.',
        },
      },
    },
    searchFailure: {
      id: 'unit.confirmOwnedPlaylistTarget.searchFailure',
      title: 'propagates the original failure from the ownership search',
      condition: 'The search cannot establish whether the playlist belongs to the channel.',
      expectedResult:
        'Returns the same failure object after a single search and skips the Liked videos lookup.',
      patterns: {
        network: { label: 'network failure', condition: 'The search returns a network error.' },
        cycle: {
          label: 'repeated token',
          condition: 'The search reports an invalid upstream response.',
        },
      },
    },
    alreadyAborted: {
      id: 'unit.confirmOwnedPlaylistTarget.alreadyAborted',
      title: 'prioritizes cancellation before checking a reserved ID',
      condition: 'The signal is already aborted when a reserved playlist is supplied.',
      expectedResult: 'Rejects with the original reason and performs neither lookup.',
    },
    cancelled: {
      id: 'unit.confirmOwnedPlaylistTarget.cancelled',
      title: 'honors cancellation as the search completes',
      condition: 'The ownership search aborts the signal before its promise resolves.',
      expectedResult:
        'Rejects with the original reason after one search and skips the Liked videos lookup.',
      patterns: {
        match: { label: 'match', condition: 'The search found the target.' },
        missing: { label: 'missing', condition: 'The search reached the end without a match.' },
        failure: { label: 'failure', condition: 'The search returned an error.' },
      },
    },
    ownedCount: {
      id: 'unit.confirmOwnedPlaylistTarget.ownedCount',
      title: 'reads the matching count during the ownership search',
      condition: 'The second page contains the target and a continuation.',
      expectedResult:
        'Returns the target count after two count-page requests using the original client and signal. Stops at the match without an ID-only search or a Liked videos lookup.',
      patterns: {
        empty: { label: 'empty playlist', condition: 'The target has zero items.' },
        populated: { label: 'populated playlist', condition: 'The target has seven items.' },
      },
    },
    reservedCount: {
      id: 'unit.confirmOwnedPlaylistTarget.reservedCount',
      title: 'rejects a reserved playlist before requesting counts',
      condition: 'The caller requests the item count of a reserved playlist.',
      expectedResult: 'Returns 3305 with the reserved-playlist reason and skips all lookups.',
      patterns: {
        later: { label: 'Watch later', condition: 'The input is WL.' },
        history: { label: 'watch history', condition: 'The input is HL.' },
      },
    },
    missingCount: {
      id: 'unit.confirmOwnedPlaylistTarget.missingCount',
      title: 'reports an absent target after reaching the end of the counted pages',
      condition: 'The last page has no matching row.',
      expectedResult:
        'Returns 3305 with the ownership reason after one page and skips the ID-only and Liked videos lookups.',
    },
    invalidCountPage: {
      id: 'unit.confirmOwnedPlaylistTarget.invalidCountPage',
      title: 'propagates invalid data from the counted ownership search',
      condition: 'The page data prevents the search from returning a validated target.',
      expectedResult: 'Returns 3006 and stops reading at the invalid page.',
      patterns: {
        absentCount: {
          label: 'missing count',
          condition: 'The first page contains the target without its required count.',
        },
        repeatedToken: {
          label: 'token cycle',
          condition: 'The second page repeats the preceding continuation token.',
        },
      },
    },
    countFailure: {
      id: 'unit.confirmOwnedPlaylistTarget.countFailure',
      title: 'preserves a retrieval error from a later counted page',
      condition: 'The first page has a continuation and fetching the second page fails.',
      expectedResult: 'Returns the same network failure object after two page requests.',
    },
    cancelledCount: {
      id: 'unit.confirmOwnedPlaylistTarget.cancelledCount',
      title: 'gives cancellation priority over a successful item count',
      condition: 'The request is cancelled as the page containing the target returns.',
      expectedResult: 'Rejects with the same cancellation reason after one page request.',
    },
  },
} as const satisfies CaseSuite
