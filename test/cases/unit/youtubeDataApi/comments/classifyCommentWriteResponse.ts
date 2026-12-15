import type { CaseSuite } from '#test/cases/types'

export const classifyCommentWriteResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/classifyCommentWriteResponse.test.ts',
  cases: {
    created: {
      id: 'unit.classifyCommentWriteResponse.created',
      title: 'confirms the destination and compares original text',
      condition: 'An insert returns the requested destination and a new comment ID.',
      expectedResult:
        'Returns the identifiers, author if supplied, text comparison and visibility independently.',
      patterns: {
        parent: {
          label: 'new thread',
          condition: 'Parent and thread IDs differ. The author and text match.',
        },
        absent: {
          label: 'no parent attributes',
          condition:
            'The parent ID is present without a comment snippet. Visibility and original text are unknown.',
        },
        reply: {
          label: 'held reply',
          condition: 'The reply is held and the original text is missing. Display text is ignored.',
        },
        empty: {
          label: 'empty original',
          condition:
            'The returned original is empty. Keep the empty string instead of replacing it with null.',
        },
        changed: {
          label: 'different whitespace',
          condition:
            'Only leading whitespace and line breaks differ. Preserve the returned original.',
        },
        noAuthor: {
          label: 'author value absent',
          condition: 'The author has no value. Do not substitute the selected channel.',
        },
        nullAuthor: {
          label: 'null author',
          condition: 'The author field is null and the text matches.',
        },
        nullValue: {
          label: 'null author ID',
          condition: 'The author ID is explicitly null and the original is not a string.',
        },
      },
    },
    visibility: {
      id: 'unit.classifyCommentWriteResponse.visibility',
      title: 'interprets visibility independently of acceptance',
      condition: 'A reply was created under the expected parent.',
      expectedResult:
        'Keeps replied and returns the corresponding visibility. Only omission among otherwise valid fields implies publication.',
      patterns: {
        published: {
          label: 'published',
          condition: 'The response explicitly reports publication.',
        },
        omitted: { label: 'omitted', condition: 'Only the moderation field is missing.' },
        held: { label: 'held for review', condition: 'The comment is pending approval.' },
        spam: { label: 'likely spam', condition: 'The comment is flagged as likely spam.' },
        rejected: {
          label: 'publication rejected',
          condition: 'Moderation rejected publication after the write succeeded.',
        },
        nullValue: { label: 'null', condition: 'The moderation field is explicitly null.' },
        unknown: { label: 'unknown', condition: 'The moderation field has a future value.' },
        malformed: { label: 'malformed', condition: 'The moderation field is a number.' },
      },
    },
    invalid: {
      id: 'unit.classifyCommentWriteResponse.invalid',
      title: 'withholds text for an unverified target',
      condition: 'A 2xx response lacks reliable evidence or contradicts the confirmed target.',
      expectedResult:
        'Returns unconfirmed with 3606, no identifiers and no returned text. Distinguishes missing evidence from contradictory identifiers.',
      patterns: {
        thread: { label: 'missing thread ID', condition: 'The thread has no ID.' },
        parent: {
          label: 'missing parent ID',
          condition: 'The new thread has no parent comment ID.',
        },
        video: {
          label: 'different video',
          condition: 'The returned thread belongs to another video.',
        },
        parentAsReply: {
          label: 'unexpected parent',
          condition: 'The new top-level comment claims to be a reply.',
        },
        reply: { label: 'missing reply ID', condition: 'The new reply has no ID.' },
        invalidId: {
          label: 'multiple IDs',
          condition: 'A comma separates IDs in the reply ID field.',
        },
        noDestination: {
          label: 'missing reply destination',
          condition: 'The reply omits the parent ID.',
        },
        noSnippet: { label: 'missing reply snippet', condition: 'The reply has no snippet.' },
        malformed: {
          label: 'malformed snippet',
          condition: 'The reply attributes are not an object.',
        },
        malformedAuthor: {
          label: 'malformed author',
          condition: 'The author has an invalid structure on an edit response.',
        },
        destination: {
          label: 'different reply destination',
          condition: 'The reply points to another parent.',
        },
        self: {
          label: 'reply equals parent',
          condition: 'The returned reply ID equals its parent ID.',
        },
        author: {
          label: 'different author',
          condition: 'The returned author conflicts with the selected channel.',
        },
        editedId: {
          label: 'edit ID differs',
          condition: 'The edited ID differs and the response contains another comment’s text.',
        },
        editedParent: {
          label: 'edit parent differs',
          condition: 'The comment ID matches but the parent ID is different.',
        },
        editedAuthor: {
          label: 'edit author differs',
          condition: 'The comment ID matches but the author differs.',
        },
        editedVideo: {
          label: 'edit video differs',
          condition: 'The reply has a conflicting video ID.',
        },
      },
    },
    edited: {
      id: 'unit.classifyCommentWriteResponse.edited',
      title: 'compares the edited original without normalization',
      condition: 'A 2xx edit response identifies the verified reply.',
      expectedResult:
        'Only an exact match succeeds. Returns the different original if available, otherwise null.',
      patterns: {
        match: {
          label: 'exact match',
          condition: 'Whitespace and line breaks match the submitted text.',
        },
        whitespace: { label: 'trimmed', condition: 'Surrounding whitespace was removed.' },
        newline: {
          label: 'line endings',
          condition: 'The returned original has LF instead of CRLF.',
        },
        empty: { label: 'empty text', condition: 'The returned original is an empty string.' },
        unicode: {
          label: 'Unicode form',
          condition: 'The returned text uses a different normalization form.',
        },
        missing: { label: 'absent original', condition: 'Only the display text matches.' },
        nullValue: { label: 'null original', condition: 'The original is explicitly null.' },
        number: { label: 'invalid original', condition: 'The original is a number.' },
      },
    },
    transport: {
      id: 'unit.classifyCommentWriteResponse.transport',
      title: 'classifies the transport result of one write',
      condition: 'The original request was dispatched.',
      expectedResult:
        'Uses HTTP rejection status even with an unreadable body. Other uncertain outcomes retain a safe explanation and never expose the underlying cause.',
      patterns: {
        denied: { label: 'forbidden', condition: 'A 403 response cannot be parsed.' },
        unauthorized: { label: 'unauthorized', condition: 'A 401 response uses OAuth.' },
        rate: { label: 'rate limited', condition: 'A 429 response indicates a rate limit.' },
        timedOut: { label: 'upstream timeout', condition: 'A 408 response has an error body.' },
        upstream: { label: 'server error', condition: 'A 503 error includes a quota reason.' },
        disconnect: { label: 'disconnected', condition: 'The request fails without a response.' },
        deadline: {
          label: 'request deadline',
          condition: 'The deadline expires before any status arrives.',
        },
        reading: {
          label: 'body deadline',
          condition: 'The deadline expires during a 200 response.',
        },
        json: {
          label: 'invalid JSON',
          condition: 'The response has a success status but parsing fails.',
        },
        redirect: { label: 'redirect', condition: 'The transport reports a 307 response.' },
        empty: {
          label: 'creation without content',
          condition: 'A 204 response has no creation IDs.',
        },
        deleteNoContent: { label: 'successful deletion', condition: 'The deletion returns 204.' },
        deleteDeadline: {
          label: 'deadline after deletion status',
          condition: 'A 204 has already arrived when the response-body deadline expires.',
          expectedResult: 'Confirms the deletion because no response body is required.',
        },
        deleteBody: {
          label: 'unexpected deletion response',
          condition: 'The deletion returns 200 and a JSON object.',
        },
      },
    },
  },
} as const satisfies CaseSuite
