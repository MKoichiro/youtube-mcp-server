import { assert, describe, expect, it } from 'vitest'

import { classifyCommentWriteResponse } from '#src/youtubeDataApi/comments/classifyCommentWriteResponse'
import { caseRows } from '#test/cases/helpers'
import { classifyCommentWriteResponseSuite } from '#test/cases/unit/youtubeDataApi/comments/classifyCommentWriteResponse'
import { YTF } from '#test/fixtures/youtube'

const cases = classifyCommentWriteResponseSuite.cases
const expectedActiveChannelId = 'UC' + 'a'.repeat(22)
const videoId = YTF.VIDEO_ID.DEFAULT
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const commentId = 'reply-3'
const text = '  Caf\u00e9\r\ntext\n'
const video = { videoId, expectedActiveChannelId }
const post = {
  write: { operation: 'post', requestedTarget: video, text },
  parentCommentId: null,
} as const
const reply = {
  write: { operation: 'reply', requestedTarget: { ...video, threadId, parentCommentId }, text },
  parentCommentId,
} as const
const target = { ...video, threadId, commentType: 'reply', commentId } as const
const update = {
  write: { operation: 'update', requestedTarget: target, text },
  parentCommentId,
} as const
const remove = { write: { operation: 'delete', requestedTarget: target }, parentCommentId } as const
const parentId = parentCommentId
const authorChannelId = { value: expectedActiveChannelId }
const otherAuthor = { value: 'UC' + 'b'.repeat(22) }
const different = 'Different text from the response'
const cause = new Error('private transport details')

/**
 * @param snippet - Optional attributes of the new top-level comment.
 * @returns A response with distinct IDs for the thread and parent.
 */
const thread = (snippet?: object) => ({
  id: threadId,
  snippet: { videoId, topLevelComment: { id: parentCommentId, ...(snippet && { snippet }) } },
})

/**
 * @param snippet - Attributes of the new or edited reply, overriding the default parent.
 * @returns A response identifying the reply and parent.
 */
const comment = (snippet: object) => ({ id: commentId, snippet: { parentId, ...snippet } })

/**
 * @param body - Parsed body of a successful HTTP response.
 * @returns The transport result before any comment-specific validation.
 */
const response = (body: unknown) => ({ kind: 'response', status: 200, body }) as const

describe('classifyCommentWriteResponse', () => {
  it.each(
    caseRows(cases.created, {
      parent: {
        prepared: post,
        body: thread({ authorChannelId, textOriginal: text }),
        author: expectedActiveChannelId,
        matches: true,
        returned: null,
        visibility: 'published',
      },
      absent: {
        prepared: post,
        body: thread(),
        author: null,
        matches: null,
        returned: null,
        visibility: 'unknown',
      },
      reply: {
        prepared: reply,
        body: comment({ textDisplay: text, moderationStatus: 'heldForReview' }),
        author: null,
        matches: null,
        returned: null,
        visibility: 'heldForReview',
      },
      empty: {
        prepared: reply,
        body: comment({ textOriginal: '' }),
        author: null,
        matches: false,
        returned: '',
        visibility: 'published',
      },
      changed: {
        prepared: post,
        body: thread({ textOriginal: text.trim() }),
        author: null,
        matches: false,
        returned: text.trim(),
        visibility: 'published',
      },
      noAuthor: {
        prepared: post,
        body: thread({ authorChannelId: {}, textOriginal: text }),
        author: null,
        matches: true,
        returned: null,
        visibility: 'published',
      },
      nullAuthor: {
        prepared: reply,
        body: comment({ authorChannelId: null, textOriginal: text }),
        author: null,
        matches: true,
        returned: null,
        visibility: 'published',
      },
      nullValue: {
        prepared: reply,
        body: comment({ authorChannelId: { value: null }, textOriginal: 1 }),
        author: null,
        matches: null,
        returned: null,
        visibility: 'published',
      },
    }),
  )('$name', ({ data: { prepared, body, author, matches, returned, visibility } }) => {
    expect(classifyCommentWriteResponse(prepared, response(body))).toStrictEqual({
      status: prepared === post ? 'posted' : 'replied',
      threadId,
      commentId: prepared === post ? parentCommentId : commentId,
      authorChannelId: author,
      textMatches: matches,
      returnedText: returned,
      moderationStatus: visibility,
    })
  })

  it.each(
    caseRows(cases.visibility, {
      published: [{ moderationStatus: 'published' }, 'published'],
      omitted: [{}, 'published'],
      held: [{ moderationStatus: 'heldForReview' }, 'heldForReview'],
      spam: [{ moderationStatus: 'likelySpam' }, 'likelySpam'],
      rejected: [{ moderationStatus: 'rejected' }, 'rejected'],
      nullValue: [{ moderationStatus: null }, 'unknown'],
      unknown: [{ moderationStatus: 'future' }, 'unknown'],
      malformed: [{ moderationStatus: 42 }, 'unknown'],
    } as const),
  )('$name', ({ data: [attributes, moderationStatus] }) => {
    expect(classifyCommentWriteResponse(reply, response(comment(attributes)))).toMatchObject({
      status: 'replied',
      moderationStatus,
    })
  })

  const missing = 'missing identifier'
  const mismatch = 'target mismatch'
  const privateText = { textOriginal: different }
  it.each(
    caseRows(cases.invalid, {
      thread: [post, { snippet: thread(privateText).snippet }, missing],
      parent: [
        post,
        { id: threadId, snippet: { videoId, topLevelComment: { snippet: privateText } } },
        missing,
      ],
      video: [
        post,
        {
          id: threadId,
          snippet: { ...thread(privateText).snippet, videoId: YTF.VIDEO_ID.MISSING },
        },
        mismatch,
      ],
      parentAsReply: [post, thread({ ...privateText, parentId: 'another' }), mismatch],
      reply: [reply, { snippet: { parentId, ...privateText } }, missing],
      invalidId: [reply, { ...comment(privateText), id: 'a,b' }, missing],
      noDestination: [reply, { id: commentId, snippet: privateText }, missing],
      noSnippet: [reply, { id: commentId }, missing],
      malformed: [reply, { id: commentId, snippet: 'not an object' }, 'unexpected response'],
      malformedAuthor: [
        update,
        comment({ ...privateText, authorChannelId: 'not an object' }),
        'unexpected response',
      ],
      destination: [reply, comment({ ...privateText, parentId: 'another' }), mismatch],
      self: [reply, { ...comment(privateText), id: parentId }, mismatch],
      author: [reply, comment({ ...privateText, authorChannelId: otherAuthor }), mismatch],
      editedId: [update, { ...comment(privateText), id: 'another' }, mismatch],
      editedParent: [update, comment({ ...privateText, parentId: 'another' }), mismatch],
      editedAuthor: [update, comment({ ...privateText, authorChannelId: otherAuthor }), mismatch],
      editedVideo: [update, comment({ ...privateText, videoId: YTF.VIDEO_ID.MISSING }), mismatch],
    } as const),
  )('$name', ({ data: [prepared, body, reason] }) => {
    const result = classifyCommentWriteResponse(prepared, response(body))
    assert(result.status === 'unconfirmed')
    expect(result.error.code).toBe(3606)
    expect(result.error.message).toContain(reason)
    expect(result.returnedText).toBeNull()
    expect(Object.keys(result).sort()).toEqual(['error', 'returnedText', 'status'])
    expect(JSON.stringify(result)).not.toContain(different)
  })

  it.each(
    caseRows(cases.edited, {
      match: [{ textOriginal: text }, null],
      whitespace: [{ textOriginal: text.trim() }, text.trim()],
      newline: [{ textOriginal: text.replace('\r\n', '\n') }, text.replace('\r\n', '\n')],
      empty: [{ textOriginal: '' }, ''],
      unicode: [{ textOriginal: text.normalize('NFD') }, text.normalize('NFD')],
      missing: [{ textDisplay: text }, null],
      nullValue: [{ textOriginal: null }, null],
      number: [{ textOriginal: 1 }, null],
    } as const),
  )('$name', ({ data: [snippet, returnedText] }) => {
    const result = classifyCommentWriteResponse(
      update,
      response(comment({ ...snippet, moderationStatus: 'heldForReview' })),
    )
    if ('textOriginal' in snippet && snippet.textOriginal === text) {
      expect(result).toStrictEqual({
        status: 'updated',
        moderationStatus: 'heldForReview',
        returnedText: null,
      })
      return
    }
    assert(result.status === 'unconfirmed')
    expect(result.error.code).toBe(3606)
    expect(result.error.message).toContain(
      returnedText === null ? 'missing original text' : 'different original text',
    )
    expect(result.returnedText).toBe(returnedText)
  })

  it.each(
    caseRows(cases.transport, {
      denied: [
        post,
        { kind: 'bodyError', status: 403, cause, timedOut: false },
        'failed',
        3009,
        null,
      ],
      unauthorized: [post, { kind: 'response', status: 401, body: {} }, 'failed', 3003, null],
      rate: [reply, { kind: 'response', status: 429, body: {} }, 'failed', 3011, null],
      timedOut: [
        update,
        { kind: 'response', status: 408, body: {} },
        'unconfirmed',
        3606,
        'deadline exceeded',
      ],
      upstream: [
        reply,
        {
          kind: 'response',
          status: 503,
          body: { error: { errors: [{ reason: 'quotaExceeded' }] } },
        },
        'unconfirmed',
        3606,
        'upstream failure',
      ],
      disconnect: [
        remove,
        { kind: 'requestError', cause, timedOut: false },
        'unconfirmed',
        3606,
        'connection lost',
      ],
      deadline: [
        post,
        { kind: 'requestError', cause, timedOut: true },
        'unconfirmed',
        3606,
        'deadline exceeded',
      ],
      reading: [
        post,
        { kind: 'bodyError', status: 200, cause, timedOut: true },
        'unconfirmed',
        3606,
        'deadline exceeded',
      ],
      json: [
        reply,
        { kind: 'bodyError', status: 201, cause, timedOut: false },
        'unconfirmed',
        3606,
        'unreadable response',
      ],
      redirect: [
        update,
        { kind: 'response', status: 307, body: {} },
        'unconfirmed',
        3606,
        'unexpected response',
      ],
      empty: [post, { kind: 'noContent', status: 204 }, 'unconfirmed', 3606, 'unexpected response'],
      deleteNoContent: [remove, { kind: 'noContent', status: 204 }, 'deleted', null, null],
      deleteDeadline: [
        remove,
        { kind: 'bodyError', status: 204, cause, timedOut: true },
        'deleted',
        null,
        null,
      ],
      deleteBody: [remove, response({}), 'unconfirmed', 3606, 'unexpected response'],
    } as const),
  )('$name', ({ data: [prepared, observed, status, code, reason] }) => {
    const result = classifyCommentWriteResponse(prepared, observed)
    expect(result.status).toBe(status)
    if (status === 'deleted') {
      expect(result).toStrictEqual({ status: 'deleted' })
      return
    }
    assert('error' in result)
    expect(result.error.code).toBe(code)
    expect(result.error).not.toHaveProperty('cause')
    expect(result.error.message).not.toContain(cause.message)
    if (reason) {
      expect(result.error.message).toContain(reason)
      expect(result.error.message).toContain(prepared.write.operation)
    }
  })
})
