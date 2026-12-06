import { describe, expect, it } from 'vitest'

import { parseCommentRepliesResponse } from '#src/youtubeDataApi/comments/parseCommentRepliesResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseCommentRepliesResponseSuite } from '#test/cases/unit/youtubeDataApi/comments/parseCommentRepliesResponse'

const cases = parseCommentRepliesResponseSuite.cases
const parentId = 'parent-7'
const token = ' +/次=\n'
const first = { id: 'reply-A', snippet: { parentId, textDisplay: 'First' } }
const second = {
  id: 'reply-B',
  snippet: { parentId, moderationStatus: 'published', textDisplay: 'Second' },
}
const held = { snippet: { moderationStatus: 'heldForReview' } }
const spam = { snippet: { moderationStatus: 'likelySpam' } }
const rejected = { snippet: { moderationStatus: 'rejected' } }

describe('parseCommentRepliesResponse', () => {
  it(caseTitle(cases.order), () => {
    const input = { items: [second, held, first, spam, second, rejected], nextPageToken: token }
    expect(parseCommentRepliesResponse(input, parentId)).toMatchObject({
      ok: true,
      data: {
        replies: [
          { commentId: 'reply-B', text: 'Second' },
          { commentId: 'reply-A', text: 'First' },
          { commentId: 'reply-B', text: 'Second' },
        ],
        nextPageToken: token,
      },
    })
  })

  it.each(
    caseRows(cases.empty, {
      emptyFinal: { input: { items: [] }, expectedToken: null },
      filteredFinal: { input: { items: [held], nextPageToken: null }, expectedToken: null },
      emptyWithToken: { input: { items: [], nextPageToken: token }, expectedToken: token },
      filteredWithToken: {
        input: { items: [held, spam], nextPageToken: token },
        expectedToken: token,
      },
    }),
  )('$name', ({ data: { input, expectedToken } }) => {
    expect(parseCommentRepliesResponse(input, parentId)).toStrictEqual({
      ok: true,
      data: { replies: [], nextPageToken: expectedToken },
    })
  })

  it.each(
    caseRows(cases.invalid, {
      nullResponse: { input: null, path: '$' },
      arrayResponse: { input: [], path: '$' },
      missingItems: { input: { nextPageToken: token }, path: '$.items' },
      invalidItems: { input: { items: {} }, path: '$.items' },
      emptyToken: { input: { items: [first], nextPageToken: '' }, path: '$.nextPageToken' },
      numericToken: { input: { items: [], nextPageToken: 0 }, path: '$.nextPageToken' },
      missingReplyId: {
        input: { items: [held, first, { snippet: { parentId } }], nextPageToken: token },
        path: '$.items.2.id',
      },
      missingParentId: {
        input: { items: [first, { id: 'reply-C', snippet: {} }], nextPageToken: token },
        path: '$.items.1.snippet.parentId',
      },
      unknownStatus: {
        input: {
          items: [first, { id: 'reply-C', snippet: { parentId, moderationStatus: 'unknown' } }],
        },
        path: '$.items.1.snippet.moderationStatus',
      },
    }),
  )('$name', ({ data: { input, path } }) => {
    const result = parseCommentRepliesResponse(input, parentId)
    expect(result).toMatchObject({
      ok: false,
      error: { code: 3006, params: { details: [{ path }] } },
    })
    expect(result).not.toHaveProperty('data')
  })

  it(caseTitle(cases.wrongParent), () => {
    const wrong = { id: 'reply-C', snippet: { parentId: 'other-parent' } }
    const result = parseCommentRepliesResponse(
      { items: [first, wrong], nextPageToken: token },
      parentId,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(result).not.toHaveProperty('data')
  })
})
