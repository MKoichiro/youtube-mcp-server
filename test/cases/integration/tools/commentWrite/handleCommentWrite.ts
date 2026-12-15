import type { CaseSuite } from '#test/cases/types'

export const handleCommentWriteSuite = {
  testFile: 'test/integration/tools/commentWrite/handleCommentWrite.test.ts',
  cases: {
    success: {
      id: 'integration.handleCommentWrite.success',
      title: 'returns only the fields permitted for a confirmed write',
      condition: 'The selected channel has write access and all checks succeed.',
      expectedResult:
        'Returns verified identifiers and the exact public result. Performs only the necessary reads followed by one write on the original channel.',
      patterns: {
        post: {
          label: 'new parent',
          condition:
            'The thread ID differs from the parent ID. The response omits the author and the original matches.',
        },
        reply: {
          label: 'held reply',
          condition:
            'The response identifies a new reply under the expected parent, with different text and pending publication.',
        },
        editParent: {
          label: 'edit parent',
          condition: 'An edit returns the expected parent and original.',
        },
        editReply: {
          label: 'edit reply',
          condition: 'An edit identifies the reply and original with unknown visibility.',
        },
        deleteParent: {
          label: 'delete parent',
          condition: 'Deleting the parent returns an empty 204.',
        },
        deleteReply: {
          label: 'delete reply',
          condition: 'Deleting the reply returns an empty 204.',
        },
      },
    },
    invalid: {
      id: 'integration.handleCommentWrite.invalid',
      title: 'does not construct a result for an invalid video',
      condition: 'A video reference cannot be normalized.',
      expectedResult:
        'Returns the input error without a result body or any authorization or API calls.',
    },
    mismatch: {
      id: 'integration.handleCommentWrite.mismatch',
      title: 'retains the error when the requested channel is not active',
      condition: 'The authorization provider reports a mismatch at entry.',
      expectedResult:
        'Returns notExecuted with the original 3237 error and requested identifiers, without any lookups or writes.',
      patterns: {
        post: { label: 'post', condition: 'The request identifies only the video and channel.' },
        reply: { label: 'reply', condition: 'The request identifies a thread and its parent.' },
        editReply: { label: 'edit reply', condition: 'The request identifies the existing reply.' },
        deleteParent: {
          label: 'delete parent',
          condition: 'The request identifies the existing parent.',
        },
      },
    },
    before: {
      id: 'integration.handleCommentWrite.before',
      title: 'stops when a precondition fails',
      condition: 'An edit to a reply encounters a failure before dispatch.',
      expectedResult:
        'Preserves the specific error and requested identifiers. Does not send the edit or perform further checks.',
      patterns: {
        readDenied: {
          label: 'lookup denied',
          condition: 'The SDK receives a 401 while reading the thread.',
        },
        disconnected: {
          label: 'lookup connection lost',
          condition: 'The connection fails while reading the thread.',
        },
        noReply: { label: 'reply missing', condition: 'The reply lookup returns no items.' },
        changed: {
          label: 'channel switched',
          condition: 'The final channel check fails after both reads.',
        },
      },
    },
    rejected: {
      id: 'integration.handleCommentWrite.rejected',
      title: 'maps a write rejection without retrying',
      condition: 'The necessary checks pass and the write receives a method-specific HTTP error.',
      expectedResult:
        'Returns failed with a public code, a safe message and only the requested identifiers. Neither the raw body nor the private input appears in the failure.',
      patterns: {
        post: { label: 'posting disabled', condition: 'The video does not accept comments.' },
        reply: {
          label: 'parent unavailable',
          condition: 'The parent is no longer available after the lookup.',
        },
        editReply: {
          label: 'reply unavailable',
          condition: 'YouTube cannot find the reply after both checks.',
        },
        deleteParent: {
          label: 'ambiguous deletion refusal',
          condition: 'YouTube reports a processing failure for the parent.',
        },
      },
    },
    interrupted: {
      id: 'integration.handleCommentWrite.interrupted',
      title: 'leaves an interrupted write unconfirmed',
      condition: 'The SDK loses the connection while dispatching a verified request.',
      expectedResult:
        'Returns 3606 with normalized requested identifiers, no original text and no private cause. Does not retry or query the outcome.',
      patterns: {
        post: { label: 'post', condition: 'The request identifies only the video and channel.' },
        reply: { label: 'reply', condition: 'The request identifies a thread and its parent.' },
        editReply: { label: 'edit reply', condition: 'The request identifies the existing reply.' },
        deleteParent: {
          label: 'delete parent',
          condition: 'The request identifies the existing parent.',
        },
      },
    },
    edited: {
      id: 'integration.handleCommentWrite.edited',
      title: 'exposes only the original of a verified edit target',
      condition: 'The response text differs from the submitted replacement.',
      expectedResult:
        'Preserves an empty or modified original only when the target matches. The edit remains unconfirmed and no extra lookup occurs.',
      patterns: {
        different: {
          label: 'changed text',
          condition: 'The same reply has different original text.',
        },
        empty: { label: 'empty text', condition: 'The same reply has an empty original.' },
        wrong: {
          label: 'different target',
          condition: 'A response for another reply contains private text.',
        },
      },
    },
    cancelled: {
      id: 'integration.handleCommentWrite.cancelled',
      title: 'propagates cancellation after dispatch',
      condition: 'The caller cancels a pending write while the SDK is returning a response.',
      expectedResult:
        'Rejects with the cancellation reason without a retry or a verification read.',
    },
  },
} as const satisfies CaseSuite
