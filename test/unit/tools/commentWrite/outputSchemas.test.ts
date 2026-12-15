import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  deleteCommentOutputSchema,
  type DeleteCommentResult,
} from '#src/tools/deleteComment/schema/structuredContentSchema'
import {
  postCommentOutputSchema,
  type PostCommentResult,
} from '#src/tools/postComment/schema/structuredContentSchema'
import {
  replyToCommentOutputSchema,
  type ReplyToCommentResult,
} from '#src/tools/replyToComment/schema/structuredContentSchema'
import {
  updateCommentOutputSchema,
  type UpdateCommentResult,
} from '#src/tools/updateComment/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { commentWriteOutputSchemasSuite } from '#test/cases/unit/tools/commentWrite/outputSchemas'

const cases = commentWriteOutputSchemasSuite.cases
const validator = new AjvJsonSchemaValidator()
const videoId = '01234567890'
const authorChannelId = 'UC0123456789012345678901'
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const video = { videoId, expectedActiveChannelId: authorChannelId }
const destination = { ...video, threadId, parentCommentId }
const existing = { ...video, threadId, commentType: 'reply', commentId: 'reply-1' }
const parent = {
  videoId,
  threadId,
  commentType: 'topLevel',
  commentId: parentCommentId,
  parentCommentId: null,
  authorChannelId,
  error: null,
}
const reply = { ...parent, commentType: 'reply', commentId: 'reply-1', parentCommentId }
const posted = {
  ...parent,
  status: 'posted',
  moderationStatus: 'published',
  textMatches: true,
  returnedText: null,
}
const replied = {
  ...reply,
  status: 'replied',
  moderationStatus: 'heldForReview',
  textMatches: false,
  returnedText: '',
}
const updated = { ...reply, status: 'updated', moderationStatus: 'unknown', returnedText: null }
const deleted = { ...parent, status: 'deleted' }
const stopped = { status: 'notExecuted', error: { code: 3210, message: 'The selection changed.' } }
const failed = { status: 'failed', error: { code: 3607, message: 'Operation rejected.' } }
const uncertain = { status: 'unconfirmed', error: { code: 3606, message: 'Check YouTube.' } }

describe('comment write output schemas', () => {
  it.each(
    caseRows(cases.shape, {
      post: {
        schema: postCommentOutputSchema,
        successes: [
          posted,
          { ...posted, authorChannelId: null, textMatches: null, moderationStatus: 'likelySpam' },
        ],
        target: { requestedTarget: video, returnedText: null },
      },
      reply: {
        schema: replyToCommentOutputSchema,
        successes: [
          replied,
          {
            ...replied,
            authorChannelId: null,
            moderationStatus: 'rejected',
            returnedText: ' Other text.\n',
          },
        ],
        target: { requestedTarget: destination, returnedText: null },
      },
      update: {
        schema: updateCommentOutputSchema,
        successes: [updated, { ...updated, ...parent }],
        target: { requestedTarget: existing, returnedText: null },
      },
      deleteComment: {
        schema: deleteCommentOutputSchema,
        successes: [deleted, { ...deleted, ...reply }],
        target: { requestedTarget: existing },
      },
    }),
  )('$name', ({ data: { schema, successes, target } }) => {
    const validate = validator.getValidator(
      schema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
    )
    for (const result of [
      ...successes,
      { ...stopped, ...target },
      { ...failed, ...target },
      { ...failed, ...target, error: { code: 3007, message: 'Quota exceeded.' } },
      { ...uncertain, ...target },
    ]) {
      expect(validate(result).valid).toBe(true)
      expect(schema.parse(result)).toStrictEqual(result)
      for (const key of Object.keys(result)) {
        const missing = Object.fromEntries(Object.entries(result).filter(([name]) => name !== key))
        expect(validate(missing).valid).toBe(false)
        expect(schema.safeParse(missing).success).toBe(false)
        expect(schema.safeParse({ ...result, [key]: undefined }).success).toBe(false)
      }
    }
    const { requestedTarget } = target
    for (const key of Object.keys(requestedTarget)) {
      const missing = Object.fromEntries(
        Object.entries(requestedTarget).filter(([name]) => name !== key),
      )
      const result = { ...stopped, ...target, requestedTarget: missing }
      expect(validate(result).valid).toBe(false)
      expect(schema.safeParse(result).success).toBe(false)
    }
  })

  it(caseTitle(cases.mismatch), () => {
    const validate = validator.getValidator(
      updateCommentOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
    )
    for (const returnedText of ['', '  Different.\n']) {
      const result = { ...uncertain, requestedTarget: existing, returnedText }
      expect(validate(result).valid).toBe(true)
      expect(updateCommentOutputSchema.parse(result)).toStrictEqual(result)
    }
  })

  it.each(
    caseRows(cases.invalid, {
      successError: { schema: postCommentOutputSchema, value: { ...posted, error: failed.error } },
      unverifiedTarget: {
        schema: postCommentOutputSchema,
        value: { ...posted, requestedTarget: video },
      },
      wrongType: {
        schema: replyToCommentOutputSchema,
        value: { ...replied, commentType: 'topLevel' },
      },
      badAuthor: {
        schema: postCommentOutputSchema,
        value: { ...posted, authorChannelId: '@creator' },
      },
      missingAuthor: {
        schema: updateCommentOutputSchema,
        value: { ...updated, authorChannelId: null },
      },
      wrongStatus: { schema: updateCommentOutputSchema, value: posted },
      moderation: {
        schema: deleteCommentOutputSchema,
        value: { ...deleted, moderationStatus: 'published' },
      },
      badVisibility: {
        schema: replyToCommentOutputSchema,
        value: { ...replied, moderationStatus: 'private' },
      },
      textOnDelete: {
        schema: deleteCommentOutputSchema,
        value: { ...uncertain, requestedTarget: existing, returnedText: null },
      },
      replyWithoutParent: {
        schema: updateCommentOutputSchema,
        value: { ...updated, parentCommentId: null },
      },
      parentWithParent: {
        schema: deleteCommentOutputSchema,
        value: { ...deleted, parentCommentId },
      },
      invalidVideo: { schema: postCommentOutputSchema, value: { ...posted, videoId: 'video' } },
      multipleComments: {
        schema: deleteCommentOutputSchema,
        value: { ...deleted, commentId: 'a,b' },
      },
      wrongComparison: {
        schema: updateCommentOutputSchema,
        value: { ...updated, textMatches: true },
      },
      wrongText: {
        schema: updateCommentOutputSchema,
        value: { ...updated, returnedText: 'Other' },
      },
      missingMismatch: {
        schema: replyToCommentOutputSchema,
        value: { ...replied, returnedText: null },
      },
      sameText: { schema: postCommentOutputSchema, value: { ...posted, returnedText: 'Same' } },
      unknownText: {
        schema: postCommentOutputSchema,
        value: { ...posted, textMatches: null, returnedText: '' },
      },
      extraId: {
        schema: replyToCommentOutputSchema,
        value: {
          ...failed,
          requestedTarget: destination,
          returnedText: null,
          commentId: 'reply-1',
        },
      },
      injectedId: {
        schema: postCommentOutputSchema,
        value: { ...uncertain, requestedTarget: { ...video, threadId }, returnedText: null },
      },
      nestedText: {
        schema: updateCommentOutputSchema,
        value: { ...stopped, requestedTarget: { ...existing, text: 'Secret' }, returnedText: null },
      },
      editedParent: {
        schema: deleteCommentOutputSchema,
        value: { ...stopped, requestedTarget: { ...existing, parentCommentId } },
      },
      creationText: {
        schema: postCommentOutputSchema,
        value: { ...uncertain, requestedTarget: video, returnedText: 'Private' },
      },
      rejectedText: {
        schema: updateCommentOutputSchema,
        value: { ...failed, requestedTarget: existing, returnedText: 'Private' },
      },
      noError: {
        schema: replyToCommentOutputSchema,
        value: { ...failed, requestedTarget: destination, returnedText: null, error: null },
      },
      unconfirmedBefore: {
        schema: deleteCommentOutputSchema,
        value: { ...stopped, requestedTarget: existing, error: uncertain.error },
      },
      rejectedBefore: {
        schema: deleteCommentOutputSchema,
        value: { ...stopped, requestedTarget: existing, error: failed.error },
      },
      unconfirmedFailure: {
        schema: deleteCommentOutputSchema,
        value: { ...failed, requestedTarget: existing, error: uncertain.error },
      },
      wrongFailure: {
        schema: deleteCommentOutputSchema,
        value: { ...failed, requestedTarget: existing, error: stopped.error },
      },
      wrongUnconfirmed: {
        schema: deleteCommentOutputSchema,
        value: { ...uncertain, requestedTarget: existing, error: failed.error },
      },
      cause: {
        schema: deleteCommentOutputSchema,
        value: {
          ...failed,
          requestedTarget: existing,
          error: { ...failed.error, cause: 'Private' },
        },
      },
    }),
  )('$name', ({ data: { schema, value } }) => {
    const validate = validator.getValidator(
      schema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
    )
    expect(validate(value).valid).toBe(false)
    expect(schema.safeParse(value).success).toBe(false)
  })

  it(caseTitle(cases.parsedTypes), () => {
    type Posted = Extract<PostCommentResult, { status: 'posted' }>
    type Replied = Extract<ReplyToCommentResult, { status: 'replied' }>
    type Updated = Extract<UpdateCommentResult, { status: 'updated' }>
    type Deleted = Extract<DeleteCommentResult, { status: 'deleted' }>
    expectTypeOf<Posted['parentCommentId']>().toEqualTypeOf<null>()
    expectTypeOf<Replied['parentCommentId']>().toEqualTypeOf<string>()
    expectTypeOf<
      Extract<Posted | Replied, { textMatches: false }>['returnedText']
    >().toEqualTypeOf<string>()
    expectTypeOf<Updated['returnedText']>().toEqualTypeOf<null>()
    expectTypeOf<Deleted>().not.toHaveProperty('moderationStatus')
    expectTypeOf<DeleteCommentResult>().not.toHaveProperty('returnedText')
    expectTypeOf<
      Extract<UpdateCommentResult, { status: 'unconfirmed' }>['error']['code']
    >().toEqualTypeOf<3606>()
  })
})
