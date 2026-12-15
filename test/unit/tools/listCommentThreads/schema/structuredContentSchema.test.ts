import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  listCommentThreadsOutputSchema,
  type ListCommentThreadsPage,
} from '#src/tools/listCommentThreads/schema/structuredContentSchema'
import type { PublicCommentThread } from '#src/youtubeDataApi/comments/parseCommentThreadRow'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listCommentThreadsOutputSchemaSuite } from '#test/cases/unit/tools/listCommentThreads/schema/structuredContentSchema'

const cases = listCommentThreadsOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  listCommentThreadsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const nextCursor = 'comment-threads-page-2'
const parent = {
  threadId: 'thread-1',
  parentCommentId: 'parent-1',
  videoId: '01234567890',
  totalReplyCount: 2,
  text: 'Hello',
  textOriginal: 'Hello!',
  imageUrl: 'https://example.com/attached.gif',
  publishedAt: '2026-01-05T03:00:00Z',
  updatedAt: '2026-01-05T12:05:00+09:00',
  likeCount: 1,
  viewerRating: 'like',
  authorDisplayName: 'Alex',
  authorChannelId: 'UC' + 'a'.repeat(22),
  authorChannelUrl: 'https://example.com/channel',
  videoChannelId: 'UC' + 'b'.repeat(22),
} satisfies PublicCommentThread
const unavailable = {
  threadId: 'thread-2',
  parentCommentId: 'parent-2',
  videoId: '01234567890',
  totalReplyCount: null,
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
} satisfies PublicCommentThread

describe('listCommentThreadsOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      emptyFinal: { threads: [], nextCursor: null },
      emptyContinuation: { threads: [], nextCursor },
      values: { threads: [parent, unavailable], nextCursor },
      none: {
        threads: [
          {
            ...parent,
            text: '',
            textOriginal: '',
            likeCount: 0,
            totalReplyCount: 0,
            viewerRating: 'none',
          },
        ],
        nextCursor: null,
      },
      dislike: {
        threads: [
          {
            ...parent,
            viewerRating: 'dislike',
            authorDisplayName: '',
            authorChannelUrl: '',
            imageUrl: '',
          },
        ],
        nextCursor: null,
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(listCommentThreadsOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidPage, {
      noThreads: { nextCursor: null },
      noCursor: { threads: [] },
      nullThreads: { threads: null, nextCursor: null },
      emptyCursor: { threads: [], nextCursor: '' },
      numberCursor: { threads: [], nextCursor: 7 },
      rawToken: { threads: [], nextCursor, nextPageToken: 'next' },
      nullRow: { threads: [null], nextCursor },
      replies: { threads: [{ ...parent, replies: [] }], nextCursor },
      moderation: { threads: [{ ...parent, moderationStatus: 'published' }], nextCursor },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(listCommentThreadsOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidField, {
      threadNull: { threadId: null },
      threadEmpty: { threadId: '' },
      threadSpace: { threadId: 'a b' },
      parentNull: { parentCommentId: null },
      parentEmpty: { parentCommentId: '' },
      parentSpace: { parentCommentId: 'a b' },
      videoNull: { videoId: null },
      videoShort: { videoId: '123' },
      videoCharacter: { videoId: '0123456789/' },
      owner: { videoChannelId: 'PL' + 'a'.repeat(22) },
      author: { authorChannelId: 'UC123' },
      badText: { text: 0 },
      badOriginal: { textOriginal: false },
      badImage: { imageUrl: {} },
      badName: { authorDisplayName: 3 },
      badAuthorUrl: { authorChannelUrl: false },
      badPublished: { publishedAt: '2026-02-30T12:00:00Z' },
      badUpdated: { updatedAt: '2026-01-05T12:00:00' },
      unknownRating: { viewerRating: 'unknown' },
      negativeLikes: { likeCount: -1 },
      fractionLikes: { likeCount: 1.5 },
      unsafeLikes: { likeCount: Number.MAX_SAFE_INTEGER + 1 },
      negativeReplies: { totalReplyCount: -1 },
      fractionReplies: { totalReplyCount: 0.5 },
      unsafeReplies: { totalReplyCount: Number.MAX_SAFE_INTEGER + 1 },
    }),
  )('$name', ({ data }) => {
    const page = { threads: [{ ...parent, ...data }], nextCursor }
    expect(validatePublicOutput(page).valid).toBe(false)
    expect(listCommentThreadsOutputSchema.safeParse(page).success).toBe(false)
  })

  it(caseTitle(cases.missingField), () => {
    for (const key of Object.keys(parent)) {
      const incomplete = { ...parent }
      Reflect.deleteProperty(incomplete, key)
      const page = { threads: [incomplete], nextCursor }
      expect(validatePublicOutput(page).valid, key).toBe(false)
      expect(listCommentThreadsOutputSchema.safeParse(page).success, key).toBe(false)
    }
  })

  it(caseTitle(cases.rowType), () => {
    type Row = ListCommentThreadsPage['threads'][number]
    expectTypeOf<keyof Row>().toEqualTypeOf<keyof PublicCommentThread>()
    expectTypeOf<Row>().toExtend<PublicCommentThread>()
    expectTypeOf<PublicCommentThread>().toExtend<Row>()
  })
})
