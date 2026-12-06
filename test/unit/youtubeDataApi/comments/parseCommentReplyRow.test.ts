import { describe, expect, it, vi } from 'vitest'

import { parseCommentReplyRow } from '#src/youtubeDataApi/comments/parseCommentReplyRow'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseCommentReplyRowSuite } from '#test/cases/unit/youtubeDataApi/comments/parseCommentReplyRow'

const cases = parseCommentReplyRowSuite.cases
const id = 'reply-1'
const parentId = 'parent-2'
const ownerId = 'UC' + 'a'.repeat(22)
const authorId = 'UC' + 'b'.repeat(22)
const index = 3
const emptyAttributes = {
  text: null,
  textOriginal: null,
  imageUrl: null,
  publishedAt: null,
  updatedAt: null,
  likeCount: null,
  viewerRating: null,
  authorDisplayName: null,
  authorChannelId: null,
  authorChannelUrl: null,
  videoChannelId: null,
}

describe('parseCommentReplyRow', () => {
  it(caseTitle(cases.published), () => {
    const item = {
      id,
      snippet: {
        moderationStatus: 'published',
        parentId,
        channelId: ownerId,
        authorChannelId: { value: authorId },
        textDisplay: '',
        textOriginal: 'Original',
        likeCount: 0,
        viewerRating: 'none',
      },
    }
    expect(parseCommentReplyRow(item, parentId, index)).toStrictEqual({
      ok: true,
      data: {
        ...emptyAttributes,
        commentId: id,
        videoChannelId: ownerId,
        authorChannelId: authorId,
        text: '',
        textOriginal: 'Original',
        likeCount: 0,
        viewerRating: 'none',
      },
    })
  })

  it(caseTitle(cases.omitted), () => {
    expect(parseCommentReplyRow({ id, snippet: { parentId } }, parentId, index)).toStrictEqual({
      ok: true,
      data: { ...emptyAttributes, commentId: id },
    })
  })

  it.each(
    caseRows(cases.excluded, { held: 'heldForReview', spam: 'likelySpam', rejected: 'rejected' }),
  )('$name', ({ data: moderationStatus }) => {
    const readPublicField = vi.fn()
    const field = { enumerable: true, get: readPublicField }
    const snippet = Object.defineProperties(
      { moderationStatus },
      { parentId: field, textDisplay: field },
    )
    const item = Object.defineProperty({ snippet }, 'id', field)
    expect(parseCommentReplyRow(item, parentId, index)).toStrictEqual({ ok: true, data: null })
    expect(readPublicField).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalid, {
      missingItem: { item: null, path: '' },
      missingSnippet: { item: { id }, path: '.snippet' },
      unknownStatus: {
        item: { id, snippet: { parentId, moderationStatus: 'other' } },
        path: '.snippet.moderationStatus',
      },
      nullStatus: {
        item: { id, snippet: { parentId, moderationStatus: null } },
        path: '.snippet.moderationStatus',
      },
      invalidAttribute: {
        item: { id, snippet: { parentId, likeCount: '0' } },
        path: '.snippet.likeCount',
      },
      missingReplyId: { item: { snippet: { parentId } }, path: '.id' },
      nullReplyId: { item: { id: null, snippet: { parentId } }, path: '.id' },
      emptyReplyId: { item: { id: '', snippet: { parentId } }, path: '.id' },
      spacedReplyId: { item: { id: 'two IDs', snippet: { parentId } }, path: '.id' },
      missingParentId: { item: { id, snippet: {} }, path: '.snippet.parentId' },
      nullParentId: { item: { id, snippet: { parentId: null } }, path: '.snippet.parentId' },
      emptyParentId: { item: { id, snippet: { parentId: '' } }, path: '.snippet.parentId' },
      spacedParentId: { item: { id, snippet: { parentId: 'two IDs' } }, path: '.snippet.parentId' },
    }),
  )('$name', ({ data: { item, path } }) => {
    const result = parseCommentReplyRow(item, parentId, index)
    expect(result).toMatchObject({
      ok: false,
      error: { code: 3006, params: { details: [{ path: '$.items.3' + path }] } },
    })
    expect(result).not.toHaveProperty('data')
  })

  it(caseTitle(cases.wrongParent), () => {
    const item = { id, snippet: { parentId: 'other-parent', textDisplay: 'Another reply' } }
    const result = parseCommentReplyRow(item, parentId, index)
    expect(result).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(result).not.toHaveProperty('data')
  })
})
