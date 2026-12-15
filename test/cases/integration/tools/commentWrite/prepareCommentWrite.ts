import type { CaseSuite } from '#test/cases/types'

/** Validate the complete path from tool input to a prepared write using the SDK transport. */
export const prepareCommentWriteSuite = {
  testFile: 'test/integration/tools/commentWrite/prepareCommentWrite.test.ts',
  cases: {
    ready: {
      id: 'integration.prepareCommentWrite.ready',
      title: 'prepares a write using only the necessary lookups',
      condition: 'The requested channel has write access.',
      expectedResult:
        'Keeps the authorized client, normalized identifiers and any original text. Resolves the parent only for replies, requests the exact IDs in order and performs neither a write nor the final selection check.',
      patterns: {
        post: {
          label: 'new parent',
          condition: 'A video URL and text are supplied. No comment lookup is needed.',
        },
        reply: {
          label: 'reply to an attached parent',
          condition: 'The parent belongs to someone else, has an image and allows replies.',
        },
        omitted: {
          label: 'reply permission omitted',
          condition: 'The thread has no canReply field or author.',
        },
        unknown: {
          label: 'reply permission unknown',
          condition: 'The thread has a null canReply value.',
        },
        editParent: {
          label: 'edit held parent',
          condition:
            'The owned parent is held, has an empty image URL and a changed text. Replies are disabled.',
        },
        deleteParent: {
          label: 'delete parent with replies',
          condition: 'The owned parent has an image and several replies.',
        },
        editReply: {
          label: 'edit held reply',
          condition:
            'An attached parent by someone else has an owned reply with an updated text and no video ID.',
        },
        deleteReply: {
          label: 'delete attached reply',
          condition:
            'The parent has no author information. The reply has a verified author and an attachment.',
        },
      },
    },
    stopped: {
      id: 'integration.prepareCommentWrite.stopped',
      title: 'stops when the requested change cannot be verified',
      condition: 'The selected channel has write access but a target check or lookup fails.',
      expectedResult:
        'Returns the specific failure with only the normalized requested identifiers. Stops immediately without further lookups, a selection recheck or a write.',
      patterns: {
        video: {
          label: 'different video',
          condition:
            'The thread belongs to another video. Error 3601 precedes any individual reply lookup.',
        },
        wrongParent: {
          label: 'different parent',
          condition: 'The parent ID differs and replies are disabled. Error 3601 takes precedence.',
        },
        nested: {
          label: 'reply to a reply',
          condition:
            'The destination is a reply ID. Error 3601 asks for the parent without redirecting the write.',
        },
        wrongType: {
          label: 'reply treated as parent',
          condition:
            'The supplied top-level ID differs from the parent ID. Error 3601 identifies the mismatch.',
        },
        sameId: {
          label: 'parent treated as reply',
          condition:
            'A reply deletion names the parent. Error 3601 precedes any individual lookup.',
        },
        differentThread: {
          label: 'different thread',
          condition:
            'The reply is under another parent. Error 3601 takes precedence over ownership.',
        },
        noParent: {
          label: 'unverified membership',
          condition:
            'A comment requested as a reply has no parent ID. Error 3601 identifies the mismatch.',
        },
        otherParent: {
          label: 'another author on own video',
          condition:
            'An attached parent belongs to another author. Error 3602 takes precedence over the attachment.',
        },
        otherReply: {
          label: 'another reply author',
          condition: 'The channel owns the parent but not the reply. Error 3602 prevents deletion.',
        },
        noAuthor: {
          label: 'parent author missing',
          condition: 'Only the video owner is known. Error 3603 identifies the unknown author.',
        },
        nullAuthor: {
          label: 'reply author unknown',
          condition:
            'The parent is owned but the reply author ID is null. Error 3603 identifies the unknown author.',
        },
        disabled: {
          label: 'reply disabled',
          condition: 'The thread explicitly disallows replies. Error 3604 prevents the reply.',
        },
        parentImage: {
          label: 'parent image',
          condition: 'An owned parent has an image. Error 3605 prevents editing.',
        },
        replyImage: {
          label: 'reply attachment',
          condition: 'The reply itself has a GIF. Error 3605 prevents editing.',
        },
        missingThread: {
          label: 'missing thread',
          condition: 'The first lookup returns no rows. Error 3014 identifies the thread.',
        },
        missingReply: {
          label: 'missing reply',
          condition: 'The second lookup returns no rows. Error 3014 identifies the reply.',
        },
      },
    },
    invalidVideo: {
      id: 'integration.prepareCommentWrite.invalidVideo',
      title: 'rejects an invalid video reference locally',
      condition: 'A new comment request has an unrecognized video reference.',
      expectedResult:
        'Returns 2001 with no failure data and starts neither authorization nor a lookup.',
    },
    channelMismatch: {
      id: 'integration.prepareCommentWrite.channelMismatch',
      title: 'retains a channel mismatch before any lookup',
      condition: 'Authorization fails with an unexpected active channel for a reply edit.',
      expectedResult:
        'Returns the original 3237 error with guidance and the requested identifiers only. Makes no lookup or write.',
    },
    disconnected: {
      id: 'integration.prepareCommentWrite.disconnected',
      title: 'preserves a lookup failure without the private transport error',
      condition: 'The transport disconnects while fetching the thread for a reply edit.',
      expectedResult:
        'Returns a network error with no cause and only the requested identifiers. Does not retry or query the reply.',
    },
    cancelled: {
      id: 'integration.prepareCommentWrite.cancelled',
      title: 'propagates cancellation before continuing',
      condition: 'A request to edit a reply is cancelled.',
      expectedResult: 'Rejects with the original reason and makes no further calls.',
      patterns: {
        before: { label: 'before entry', condition: 'The signal is already aborted.' },
        authorization: {
          label: 'during authorization',
          condition: 'Authorization returns as cancellation occurs.',
        },
        thread: {
          label: 'during thread lookup',
          condition: 'The transport aborts on the first request.',
        },
        reply: {
          label: 'during reply lookup',
          condition: 'The transport aborts on the second request.',
        },
      },
    },
  },
} as const satisfies CaseSuite
