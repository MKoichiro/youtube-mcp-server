import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  listCommentRepliesOutputSchema,
  type ListCommentRepliesPage,
} from '#src/tools/listCommentReplies/schema/structuredContentSchema'
import type { PublicCommentReply } from '#src/youtubeDataApi/comments/parseCommentReplyRow'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listCommentRepliesOutputSchemaSuite } from '#test/cases/unit/tools/listCommentReplies/schema/structuredContentSchema'

const cases = listCommentRepliesOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  listCommentRepliesOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const parentCommentId = 'parent-1'
const nextCursor = 'comment-replies-page-2'
const emptyPage = { parentCommentId, replies: [], nextCursor: null }
const reply = {
  commentId: 'reply-2',
  text: '',
  textOriginal: 'Original',
  imageUrl: 'https://example.com/image.gif',
  publishedAt: '2026-01-05T03:00:00Z',
  updatedAt: '2026-01-05T12:05:00+09:00',
  likeCount: 0,
  viewerRating: 'none',
  authorDisplayName: 'Alex',
  authorChannelId: 'UC' + 'a'.repeat(22),
  authorChannelUrl: 'https://example.com/channel',
  videoChannelId: 'UC' + 'b'.repeat(22),
} satisfies PublicCommentReply
const unavailable = {
  commentId: 'reply-1',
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
} satisfies PublicCommentReply

describe('listCommentRepliesOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      emptyFinal: emptyPage,
      emptyContinuation: { ...emptyPage, nextCursor },
      ordered: { parentCommentId, replies: [reply, unavailable], nextCursor },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(listCommentRepliesOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidPage, {
      noParent: { replies: [], nextCursor: null },
      nullParent: { ...emptyPage, parentCommentId: null },
      emptyParent: { ...emptyPage, parentCommentId: '' },
      parentSpace: { ...emptyPage, parentCommentId: 'parent 1' },
      noReplies: { parentCommentId, nextCursor: null },
      nullReplies: { ...emptyPage, replies: null },
      noCursor: { parentCommentId, replies: [] },
      emptyCursor: { ...emptyPage, nextCursor: '' },
      rawToken: { ...emptyPage, nextPageToken: 'next' },
      nullRow: { ...emptyPage, replies: [null] },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(listCommentRepliesOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidRow, {
      nullId: { commentId: null },
      emptyId: { commentId: '' },
      idSpace: { commentId: 'reply 1' },
      parentId: { parentCommentId },
      video: { videoId: '01234567890' },
      replyCount: { totalReplyCount: 0 },
      moderation: { moderationStatus: 'published' },
      rating: { viewerRating: 'unknown' },
    }),
  )('$name', ({ data }) => {
    const page = { ...emptyPage, replies: [{ ...reply, ...data }] }
    expect(validatePublicOutput(page).valid).toBe(false)
    expect(listCommentRepliesOutputSchema.safeParse(page).success).toBe(false)
  })

  it(caseTitle(cases.missingField), () => {
    for (const key of Object.keys(reply)) {
      const incomplete = { ...reply }
      Reflect.deleteProperty(incomplete, key)
      const page = { ...emptyPage, replies: [incomplete] }
      expect(validatePublicOutput(page).valid, key).toBe(false)
      expect(listCommentRepliesOutputSchema.safeParse(page).success, key).toBe(false)
    }
  })

  it(caseTitle(cases.rowType), () => {
    type Row = ListCommentRepliesPage['replies'][number]
    expectTypeOf<keyof Row>().toEqualTypeOf<keyof PublicCommentReply>()
    expectTypeOf<Row>().toExtend<PublicCommentReply>()
    expectTypeOf<PublicCommentReply>().toExtend<Row>()
  })
})
