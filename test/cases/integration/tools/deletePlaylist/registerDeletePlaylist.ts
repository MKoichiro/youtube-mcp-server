import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering and calling the playlist deletion tool. */
export const registerDeletePlaylistSuite = {
  testFile: 'test/integration/tools/deletePlaylist/registerDeletePlaylist.test.ts',
  cases: {
    definition: {
      id: 'integration.registerDeletePlaylist.definition',
      title: 'publishes destructive playlist deletion and its outcome schemas',
      condition: 'The client lists tools on a server that registers only delete-playlist.',
      expectedResult:
        'The client sees the playlist argument, destructive annotation, distinct success and error schemas, and guidance for checking the result. Discovery does not request authorization or delete a playlist.',
    },
    deleted: {
      id: 'integration.registerDeletePlaylist.deleted',
      title: 'deletes the playlist identified by its URL using write access at call time',
      condition: 'The client sends an owned playlist URL and deletion succeeds.',
      expectedResult:
        'The runner supplies the same request signal to authorization, ownership lookup and deletion. The client receives the normalized ID, deleted status and null error in matching structured content and JSON text.',
    },
    invalidInput: {
      id: 'integration.registerDeletePlaylist.invalidInput',
      title: 'rejects invalid deletion arguments before running the tool',
      condition: 'The client sends arguments outside the published deletion input schema.',
      expectedResult:
        'The SDK returns an input validation error before invoking the runner, requesting authorization or deleting anything.',
      patterns: {
        missing: { label: 'missing playlist', condition: 'The playlist is omitted.' },
        wrongType: { label: 'wrong playlist type', condition: 'The playlist is a number.' },
        extra: {
          label: 'unexpected item selection',
          condition: 'The request includes playlistItemIds.',
        },
      },
    },
    invalidReference: {
      id: 'integration.registerDeletePlaylist.invalidReference',
      title: 'returns a text error when the playlist cannot be identified',
      condition: 'The client supplies a string that is not a playlist ID or supported URL.',
      expectedResult:
        'The runner returns error 2007 without structured content, requesting authorization or deleting a playlist.',
    },
    notExecuted: {
      id: 'integration.registerDeletePlaylist.notExecuted',
      title: 'reports the known target when authorization is unavailable',
      condition: 'Write authorization fails after the playlist has been identified.',
      expectedResult:
        'The client receives the ID, notExecuted status and error 3201 as structured content and matching JSON text. Ownership lookup and deletion are skipped.',
    },
    deletionFailure: {
      id: 'integration.registerDeletePlaylist.deletionFailure',
      title: 'returns the reported outcome of a deletion attempt',
      condition: 'Deletion of the owned playlist fails or has an unknown effect.',
      expectedResult:
        'The client receives the playlist ID, status and public error in structured content and matching JSON text with isError true. The deletion is requested once.',
      patterns: {
        rejected: {
          label: 'confirmed rejection',
          condition: 'Deletion reports failed with code 3305.',
        },
        lost: {
          label: 'unconfirmed deletion',
          condition: 'Deletion reports unconfirmed with code 3304.',
        },
      },
    },
  },
} as const satisfies CaseSuite
