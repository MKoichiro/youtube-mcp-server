import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the parent comment and reply listing tools. */
export const registerCommentListingsSuite = {
  testFile: 'test/integration/tools/commentPagination/registerCommentListings.test.ts',
  cases: {
    definition: {
      id: 'integration.registerCommentListings.definition',
      title: 'publishes both read-only comment tools before Google is connected',
      condition: 'An MCP client lists the tools after registering the parent and reply listings.',
      expectedResult:
        'The client sees both read-only tools with their input and output schemas. Parent rows require thread, parent and video IDs. Discovery does not run a tool or request authorization.',
    },
    invalidThreads: {
      id: 'integration.registerCommentListings.invalidThreads',
      title: 'rejects invalid parent listing arguments before requesting authorization',
      condition: 'The client supplies invalid arguments to the parent comment tool.',
      expectedResult:
        'The SDK returns an input validation error before the runner or authorization provider is called.',
    },
    invalidReplies: {
      id: 'integration.registerCommentListings.invalidReplies',
      title: 'rejects invalid reply listing arguments before requesting authorization',
      condition: 'The client supplies invalid arguments to the reply tool.',
      expectedResult:
        'The SDK returns an input validation error before the runner or authorization provider is called.',
    },
    authorization: {
      id: 'integration.registerCommentListings.authorization',
      title: 'requests comment read access for both listings and reports missing authorization',
      condition:
        'An MCP client calls each listing with valid arguments before Google is connected.',
      expectedResult:
        'Each call requests readComments access and returns the login guidance with code 3201.',
    },
    pagination: {
      id: 'integration.registerCommentListings.pagination',
      title: 'reads replies to a listed parent and continues each listing with its own cursor',
      condition:
        'The client selects a parent from the first page, reads its replies and continues the two listings using their returned cursors.',
      expectedResult:
        'The thread and parent IDs are distinct. The replies request uses the parent ID. Each cursor retrieves the next page of its listing, and the structured pages match their JSON text.',
    },
  },
} as const satisfies CaseSuite
