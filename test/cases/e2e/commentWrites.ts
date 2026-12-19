import type { CaseSuite } from '#test/cases/types'

const patterns = {
  stdio: { label: 'stdio', condition: 'The client starts the built stdio entry point.' },
  legacy: { label: 'stateful HTTP', condition: 'The client negotiates the 2025-11-25 protocol.' },
  modern: { label: 'stateless HTTP', condition: 'The client pins the 2026-07-28 protocol.' },
} as const

/** Comment writing through a built server and a child-local Google fixture. */
export const commentWritesSuite = {
  testFile: 'test/e2e/commentWrites.test.ts',
  cases: {
    writes: {
      id: 'e2e.commentWrites.writes',
      title: 'posts, replies, edits and deletes with the selected channel and returned IDs',
      condition:
        'An unlinked client gains two linked channels. It creates and lists a parent, replies and receives a held reply with different text. It edits and deletes each by ID.',
      expectedResult:
        'Public names match channel IDs. The reply stays out of public results but can be edited and deleted. Each write occurs once with the correct target and lookup count. JSON text and structured results match and logs omit private data.',
      patterns,
    },
    failures: {
      id: 'e2e.commentWrites.failures',
      title: 'distinguishes partial lookup, stopped, rejected, uncertain and cancelled requests',
      condition:
        'The second title batch fails. The user switches channels before a post and during a reply lookup and targets another author. The fixture rejects one post, loses the next response and holds the last until cancellation.',
      expectedResult:
        'The partial list retains 51 IDs. Errors 3237, 3210 and 3602 prevent dispatch. Rejection and loss return failed and unconfirmed with matching JSON text. Cancellation reaches the SDK. Only three posts reach Google and shutdown does not retry them. Logs omit text, credentials and private failure details.',
      patterns,
    },
  },
} as const satisfies CaseSuite
