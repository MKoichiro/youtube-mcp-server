import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type DeleteCommentInput,
  deleteCommentInputSchema,
} from '#src/tools/deleteComment/schema/inputSchema'
import {
  type PostCommentInput,
  postCommentInputSchema,
} from '#src/tools/postComment/schema/inputSchema'
import {
  type ReplyToCommentInput,
  replyToCommentInputSchema,
} from '#src/tools/replyToComment/schema/inputSchema'
import {
  type UpdateCommentInput,
  updateCommentInputSchema,
} from '#src/tools/updateComment/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { commentWriteInputSchemasSuite } from '#test/cases/unit/tools/commentWrite/inputSchemas'

const cases = commentWriteInputSchemasSuite.cases
const video = 'https://youtu.be/01234567890'
const expectedActiveChannelId = 'UC0123456789012345678901'
const text = '  First line\r\nSecond line\ne\u0301\t '
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const post = { video, expectedActiveChannelId, text }
const reply = { ...post, threadId, parentCommentId }
const target = {
  video,
  expectedActiveChannelId,
  threadId,
  commentType: 'reply',
  commentId: 'reply-1',
}
const edit = { ...target, text }
const parent = { ...target, commentType: 'topLevel', commentId: parentCommentId }
const validator = new AjvJsonSchemaValidator()

describe('comment write input schemas', () => {
  it.each(
    caseRows(cases.shape, {
      post: { schema: postCommentInputSchema, input: post },
      reply: { schema: replyToCommentInputSchema, input: reply },
      editReply: { schema: updateCommentInputSchema, input: edit },
      editParent: { schema: updateCommentInputSchema, input: { ...parent, text } },
      deleteReply: { schema: deleteCommentInputSchema, input: target },
      deleteParent: { schema: deleteCommentInputSchema, input: parent },
    }),
  )('$name', ({ data: { schema, input } }) => {
    const published = schema['~standard'].jsonSchema.input({ target: 'draft-2020-12' })
    const validate = validator.getValidator(published)
    const keys = Object.keys(input)
    expect(published.additionalProperties).toBe(false)
    expect(new Set(Object.keys(published.properties ?? {}))).toEqual(new Set(keys))
    expect(published.required).toHaveLength(keys.length)
    expect(published.required).toEqual(expect.arrayContaining(keys))
    expect(validate(input).valid).toBe(true)
    expect(schema.parse(input)).toStrictEqual(input)

    for (const key of keys) {
      const missing = Object.fromEntries(Object.entries(input).filter(([field]) => field !== key))
      for (const invalid of [missing, { ...input, [key]: null }]) {
        expect(validate(invalid).valid).toBe(false)
        expect(schema.safeParse(invalid).success).toBe(false)
      }
      expect(schema.safeParse({ ...input, [key]: undefined }).success).toBe(false)
    }
  })

  it(caseTitle(cases.longText), () => {
    const input = { ...post, video: '01234567890', text: text.repeat(1000) }
    const published = postCommentInputSchema['~standard'].jsonSchema.input({
      target: 'draft-2020-12',
    })
    expect(validator.getValidator(published)(input).valid).toBe(true)
    expect(postCommentInputSchema.parse(input)).toStrictEqual(input)
  })

  it.each(
    caseRows(cases.invalid, {
      handle: {
        schema: postCommentInputSchema,
        input: { ...post, expectedActiveChannelId: '@creator' },
      },
      shortId: {
        schema: replyToCommentInputSchema,
        input: { ...reply, expectedActiveChannelId: 'UC1' },
      },
      videoArray: { schema: postCommentInputSchema, input: { ...post, video: [video] } },
      emptyText: { schema: postCommentInputSchema, input: { ...post, text: '' } },
      blankReply: { schema: replyToCommentInputSchema, input: { ...reply, text: ' \t\r\n\u3000' } },
      blankEdit: { schema: updateCommentInputSchema, input: { ...edit, text: ' \n' } },
      textOnDelete: { schema: deleteCommentInputSchema, input: edit },
      threadOnPost: { schema: postCommentInputSchema, input: { ...post, threadId } },
      emptyThread: { schema: replyToCommentInputSchema, input: { ...reply, threadId: '' } },
      threads: {
        schema: replyToCommentInputSchema,
        input: { ...reply, threadId: 'thread-1,thread-2' },
      },
      parents: {
        schema: replyToCommentInputSchema,
        input: { ...reply, parentCommentId: 'parent-1,parent-2' },
      },
      comments: {
        schema: updateCommentInputSchema,
        input: { ...edit, commentId: 'reply-1,reply-2' },
      },
      spacedId: { schema: deleteCommentInputSchema, input: { ...target, commentId: 'reply 1' } },
      parentLineBreak: {
        schema: replyToCommentInputSchema,
        input: { ...reply, parentCommentId: 'parent-1\n' },
      },
      wrongType: { schema: updateCommentInputSchema, input: { ...edit, commentType: 'parent' } },
      replyWithCommentId: {
        schema: replyToCommentInputSchema,
        input: { ...post, threadId, commentId: parentCommentId },
      },
      editWithParentId: {
        schema: updateCommentInputSchema,
        input: { ...reply, commentType: 'topLevel' },
      },
      deleteWithParentId: {
        schema: deleteCommentInputSchema,
        input: {
          video,
          expectedActiveChannelId,
          threadId,
          commentType: 'topLevel',
          parentCommentId,
        },
      },
      extraParent: { schema: updateCommentInputSchema, input: { ...edit, parentCommentId } },
    }),
  )('$name', ({ data: { schema, input } }) => {
    const published = schema['~standard'].jsonSchema.input({ target: 'draft-2020-12' })
    expect(validator.getValidator(published)(input).valid).toBe(false)
    expect(schema.safeParse(input).success).toBe(false)
  })

  it(caseTitle(cases.parsedTypes), () => {
    expectTypeOf<PostCommentInput>().toEqualTypeOf<{
      video: string
      expectedActiveChannelId: string
      text: string
    }>()
    expectTypeOf<ReplyToCommentInput>().toEqualTypeOf<{
      video: string
      expectedActiveChannelId: string
      threadId: string
      parentCommentId: string
      text: string
    }>()
    expectTypeOf<UpdateCommentInput>().toEqualTypeOf<{
      video: string
      expectedActiveChannelId: string
      threadId: string
      commentType: 'topLevel' | 'reply'
      commentId: string
      text: string
    }>()
    expectTypeOf<DeleteCommentInput>().toEqualTypeOf<{
      video: string
      expectedActiveChannelId: string
      threadId: string
      commentType: 'topLevel' | 'reply'
      commentId: string
    }>()
  })
})
