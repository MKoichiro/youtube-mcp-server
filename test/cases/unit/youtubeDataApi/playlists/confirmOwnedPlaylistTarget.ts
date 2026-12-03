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
  },
} as const satisfies CaseSuite
