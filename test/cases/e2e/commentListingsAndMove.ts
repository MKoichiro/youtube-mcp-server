import type { CaseSuite } from '#test/cases/types'

const patterns = {
  stdio: { label: 'stdio', condition: 'The client starts the built stdio entry point.' },
  legacy: { label: 'stateful HTTP', condition: 'The client negotiates the 2025-11-25 protocol.' },
  modern: { label: 'stateless HTTP', condition: 'The client pins the 2026-07-28 protocol.' },
} as const

/** Comment pagination and playlist item writes as observed by a connected MCP client. */
export const commentListingsAndMoveSuite = {
  testFile: 'test/e2e/commentListingsAndMove.test.ts',
  cases: {
    comments: {
      id: 'e2e.commentListingsAndMove.comments',
      title: 'reads parent comments and resumes replies with the selected channel',
      condition:
        'An initially unlinked client receives a write-capable grant, reads threads and replies across pages, encounters disabled comments and switches channels during a lookup.',
      expectedResult:
        'Unlinked calls return the login error. The parent row carries separate thread and parent IDs. The parent ID identifies the replies and each listing resumes with its own cursor. Published rows retain their text and rating. A moderated-only page can continue, an empty final page ends, and a disabled comment section returns its public error. Switching channels prevents returning the previous viewer’s data. Successful structured results match their JSON text.',
      patterns,
    },
    move: {
      id: 'e2e.commentListingsAndMove.move',
      title: 'moves the selected playlist entry and stops after one write',
      condition:
        'The client requests an out-of-range move, a permitted move, a move rejected by YouTube, a move whose response is lost and a cancellation while YouTube holds the response.',
      expectedResult:
        'An out-of-range move sends no PUT. A confirmed move reports its position, and rejected or uncertain writes report their public error and status. Structured results match their JSON text. A cancelled call stops and the request history contains exactly one PUT for each attempted update after the server exits.',
      patterns,
    },
  },
} as const satisfies CaseSuite
