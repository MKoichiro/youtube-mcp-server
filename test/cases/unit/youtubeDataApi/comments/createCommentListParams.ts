import type { CaseSuite } from '#test/cases/types'

/** Verify the SDK parameters for listing parent comments and their replies. */
export const createCommentListParamsSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/createCommentListParams.test.ts',
  cases: {
    firstVideo: {
      id: 'unit.createCommentThreadsListParams.firstVideo',
      title: 'builds the first page of video comments in relevance order',
      condition: 'The request selects a video, relevance order, a page size of 1 and no token.',
      expectedResult:
        'Uses only the videoId filter, requests the thread ID, parent ID and published comment fields in plain text, sets maxResults to 1 and omits pageToken.',
    },
    nextVideo: {
      id: 'unit.createCommentThreadsListParams.nextVideo',
      title: 'continues the chronological listing for a video',
      condition: 'The request selects time order, a page size of 100 and an opaque token.',
      expectedResult:
        'Keeps the video filter and selected fields, requests time order and passes the size and token unchanged.',
    },
    firstChannel: {
      id: 'unit.createCommentThreadsListParams.firstChannel',
      title: 'builds the first chronological page of comments for a channel',
      condition: 'The request selects a channel, a page size of 20 and no token.',
      expectedResult:
        'Uses only the allThreadsRelatedToChannelId filter, requests the thread ID, parent ID, published comment and pagination fields, sets maxResults to 20 and omits pageToken.',
    },
    nextChannel: {
      id: 'unit.createCommentThreadsListParams.nextChannel',
      title: 'continues the chronological listing for a channel',
      condition: 'The request selects a channel, a page size of 100 and an opaque token.',
      expectedResult:
        'Keeps the channel filter, time order and selected fields, and passes the size and token unchanged.',
    },
    allowedOrders: {
      id: 'unit.createCommentThreadsListParams.allowedOrders',
      title: 'restricts relevance order to video requests',
      condition: 'The request type is narrowed by target kind.',
      expectedResult: 'Video orders are time or relevance, and the only channel order is time.',
    },
    firstReplies: {
      id: 'unit.createCommentRepliesListParams.firstReplies',
      title: 'requests replies for a parent without a continuation token',
      condition: 'The request selects a parent comment with a page size of 1.',
      expectedResult:
        'Requests plain text, the reply ID, the parent ID, the shared comment fields and the next token. Only parentId filters the replies; order and pageToken are omitted.',
    },
    nextReplies: {
      id: 'unit.createCommentRepliesListParams.nextReplies',
      title: 'passes an opaque token when continuing the replies for a parent',
      condition:
        'The request selects a parent comment with a page size of 100 and an opaque token.',
      expectedResult:
        'Keeps the selected parent, requested fields and plain text format, and passes the size and token unchanged.',
    },
  },
} as const satisfies CaseSuite
