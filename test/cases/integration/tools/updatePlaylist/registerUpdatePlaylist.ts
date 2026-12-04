import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering and calling the playlist update tool. */
export const registerUpdatePlaylistSuite = {
  testFile: 'test/integration/tools/updatePlaylist/registerUpdatePlaylist.test.ts',
  cases: {
    definition: {
      id: 'integration.registerUpdatePlaylist.definition',
      title: 'publishes partial edits, destructive annotations, and status-specific output',
      condition: 'An MCP client lists the tool before making any update.',
      expectedResult:
        'The definition requires a playlist and at least one edit, distinguishes successful, rejected and unconfirmed outcomes, and requires no authorization lookup.',
    },
    updated: {
      id: 'integration.registerUpdatePlaylist.updated',
      title: 'clears a description with the request signal and write authorization',
      condition: 'The client supplies a playlist URL and an empty description.',
      expectedResult:
        'The tool obtains write access with the runner signal, preserves the title, sends one update, and returns the normalized ID and updated status in structured content and matching JSON text.',
    },
    conflict: {
      id: 'integration.registerUpdatePlaylist.conflict',
      title: 'returns a concurrent edit as a structured failure without retrying',
      condition: 'YouTube rejects the update with HTTP 412 after the original settings were read.',
      expectedResult:
        'The client receives the normalized playlist ID, failed status and public error 3308 as structured content and matching JSON text. The update is sent only once.',
    },
    invalidReference: {
      id: 'integration.registerUpdatePlaylist.invalidReference',
      title: 'reports an invalid playlist reference without a structured body',
      condition: 'The edit is valid but the playlist reference cannot be normalized.',
      expectedResult:
        'The runner returns public error 2007 in text only, before write authorization or any YouTube request.',
    },
    invalidInput: {
      id: 'integration.registerUpdatePlaylist.invalidInput',
      title: 'rejects missing and invalid edits before entering the runner',
      condition: 'The client omits required input, supplies a null edit, or uses an unknown field.',
      expectedResult:
        'The SDK reports invalid input without starting the runner, reading authorization or sending any request.',
      patterns: {
        missingPlaylist: {
          label: 'missing playlist reference',
          condition: 'The client provides a title without specifying a playlist.',
        },
        missingEdit: {
          label: 'no edit fields',
          condition: 'The client specifies a playlist without any field to update.',
        },
        nullEdit: {
          label: 'null description alongside a valid title',
          condition: 'The client submits a valid title and an explicit null description.',
        },
        unknownField: {
          label: 'unknown property alongside a valid visibility',
          condition: 'The client submits a valid privacy status and an additional unknown field.',
        },
      },
    },
  },
} as const satisfies CaseSuite
