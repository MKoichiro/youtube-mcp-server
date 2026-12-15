import type { CaseSuite } from '#test/cases/types'

/** Verify OAuth thread lookups before a comment write. */
export const fetchCommentThreadByIdSuite = {
  testFile: 'test/integration/youtubeDataApi/comments/fetchCommentThreadById.test.ts',
  cases: {
    held: {
      id: 'integration.fetchCommentThreadById.held',
      title: 'retrieves the requested thread and its held parent by ID',
      condition:
        'The thread and its parent have distinct IDs. The held parent has an image and the thread disallows replies.',
      expectedResult:
        'Sends one OAuth GET with the ID and required fields only. Returns thread, video and parent IDs, false permission, author and image without text.',
    },
    optional: {
      id: 'integration.fetchCommentThreadById.optional',
      title: 'retains an identifiable thread with unknown optional values',
      condition: 'The thread contains valid IDs.',
      expectedResult: 'Returns null for reply permission, author and attachment.',
      patterns: {
        absent: { label: 'omitted', condition: 'The optional fields are absent.' },
        nullable: { label: 'explicit nulls', condition: 'The optional fields are null.' },
      },
    },
    unavailable: {
      id: 'integration.fetchCommentThreadById.unavailable',
      title: 'reports an unavailable thread',
      condition: 'The request specifies one thread ID.',
      expectedResult: 'Returns 3014 with target comment thread after one request.',
      patterns: {
        empty: { label: 'empty response', condition: 'The items array is empty.' },
        missing: { label: 'HTTP 404', condition: 'The reason is commentThreadNotFound.' },
      },
    },
    invalid: {
      id: 'integration.fetchCommentThreadById.invalid',
      title: 'rejects an invalid thread response',
      condition: 'The endpoint returns HTTP 200.',
      expectedResult: 'Returns 3006 with no thread data.',
      patterns: {
        missingItems: { label: 'missing array', condition: 'The items field is absent.' },
        multiple: { label: 'multiple rows', condition: 'Two rows have the requested ID.' },
        otherId: { label: 'different ID', condition: 'The thread ID differs from the request.' },
        missingId: { label: 'missing ID', condition: 'The outer thread ID is absent.' },
        invalidVideo: { label: 'invalid video', condition: 'The video ID has an invalid length.' },
        missingParent: { label: 'missing parent', condition: 'The parent comment is absent.' },
        missingParentId: { label: 'missing parent ID', condition: 'The parent comment has no ID.' },
        invalidPermission: {
          label: 'invalid permission',
          condition: 'The canReply field is a string.',
        },
      },
    },
    http: {
      id: 'integration.fetchCommentThreadById.http',
      title: 'preserves unrelated HTTP errors on a thread lookup',
      condition: 'An OAuth thread lookup fails.',
      expectedResult: 'Returns 3003 with the original HTTP status.',
      patterns: {
        otherTarget: { label: 'other resource', condition: 'HTTP 404 reports channelNotFound.' },
        oauth: { label: 'unauthorized', condition: 'HTTP 401 reports keyInvalid.' },
      },
    },
    redirect: {
      id: 'integration.fetchCommentThreadById.redirect',
      title: 'refuses a redirect during the thread lookup',
      condition: 'The original endpoint returns HTTP 307 with a redirect path.',
      expectedResult: 'Returns network error 3002 without following the redirect.',
    },
  },
} as const satisfies CaseSuite
