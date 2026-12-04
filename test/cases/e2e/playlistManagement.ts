import type { CaseSuite } from '#test/cases/types'

/** Built-server playlist management contracts across supported transports. */
export const playlistManagementSuite = {
  testFile: 'test/e2e/playlistManagement.test.ts',
  cases: {
    calls: {
      id: 'e2e.playlistManagement.calls',
      title: 'lists and manages playlists through the built server',
      condition:
        'The client reads an unlinked public channel, then manages playlists using a synthetic write grant. The fixture supplies partial completion, a version conflict and a deletion rejection.',
      expectedResult:
        'The four tools expose public successes and failures. Structured bodies match JSON text, and errors without structured content match their full public text. The SDK sends each expected request to the intended target once and stops after an unknown removal. Three v1.1.0 cursors resume. Cancellation reaches the pending YouTube lookup. The server logs omit credentials and private data.',
      patterns: {
        stdio: { label: 'stdio', condition: 'A client starts the built stdio entry point.' },
        legacy: {
          label: 'HTTP 2025-11-25',
          condition:
            'The client negotiates a legacy HTTP session. The real server observes its protocol header.',
        },
        modern: {
          label: 'HTTP 2026-07-28',
          condition:
            'The client pins the modern HTTP protocol. The real server observes its protocol header.',
        },
      },
    },
  },
} as const satisfies CaseSuite
