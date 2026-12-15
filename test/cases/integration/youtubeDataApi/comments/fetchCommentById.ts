import type { CaseSuite } from '#test/cases/types'

/** Verify OAuth lookups by comment ID before editing or deleting a reply. */
export const fetchCommentByIdSuite = {
  testFile: 'test/integration/youtubeDataApi/comments/fetchCommentById.test.ts',
  cases: {
    held: {
      id: 'integration.fetchCommentById.held',
      title: 'retrieves a held reply by its own ID without a video ID',
      condition: 'The reply includes a parent, author and image but no video ID.',
      expectedResult:
        'Sends one OAuth GET with the ID and required fields only. Returns comment and parent IDs, author and attachment without text.',
    },
    optional: {
      id: 'integration.fetchCommentById.optional',
      title: 'preserves missing relationships for the operation checks',
      condition: 'The response contains a matching comment with no confirmed parent or author.',
      expectedResult: 'Returns null for parent, author and attachment.',
      patterns: {
        absent: { label: 'omitted', condition: 'The optional fields are absent.' },
        nullable: {
          label: 'explicit nulls',
          condition: 'The parent ID, author value and attachment are null.',
        },
        missingAuthor: { label: 'missing author value', condition: 'The author object is empty.' },
      },
    },
    unavailable: {
      id: 'integration.fetchCommentById.unavailable',
      title: 'identifies the requested reply as unavailable',
      condition: 'The request specifies one comment ID.',
      expectedResult: 'Returns 3014 with target reply after one request.',
      patterns: {
        empty: { label: 'empty response', condition: 'The items array is empty.' },
        missing: { label: 'HTTP 404', condition: 'The reason is commentNotFound.' },
      },
    },
    invalid: {
      id: 'integration.fetchCommentById.invalid',
      title: 'rejects an invalid comment response',
      condition: 'The endpoint returns HTTP 200.',
      expectedResult: 'Returns 3006 with no comment data.',
      patterns: {
        missingItems: { label: 'missing array', condition: 'The items field is absent.' },
        multiple: { label: 'multiple rows', condition: 'Two rows have the requested ID.' },
        otherId: { label: 'different ID', condition: 'The comment ID differs from the request.' },
        missingSnippet: {
          label: 'missing snippet',
          condition: 'The comment contains only its ID.',
        },
        invalidParent: { label: 'invalid parent type', condition: 'The parent ID is a number.' },
        multipleParents: {
          label: 'multiple parents',
          condition: 'The parent ID contains a comma.',
        },
        invalidAuthor: {
          label: 'invalid author',
          condition: 'The author ID has an invalid format.',
        },
        invalidAttachment: { label: 'invalid image', condition: 'The image URL is a boolean.' },
      },
    },
    http: {
      id: 'integration.fetchCommentById.http',
      title: 'preserves unrelated HTTP errors on a reply lookup',
      condition: 'An OAuth comment lookup fails.',
      expectedResult: 'Returns 3003 with the original HTTP status.',
      patterns: {
        otherTarget: {
          label: 'other resource',
          condition: 'HTTP 404 reports commentThreadNotFound.',
        },
        oauth: { label: 'unauthorized', condition: 'HTTP 401 reports keyInvalid.' },
      },
    },
    redirect: {
      id: 'integration.fetchCommentById.redirect',
      title: 'refuses a redirect during the comment lookup',
      condition: 'The original endpoint returns HTTP 307 with a redirect path.',
      expectedResult: 'Returns network error 3002 without following the redirect.',
    },
  },
} as const satisfies CaseSuite
