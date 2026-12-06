import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { DEFAULT_COMMENT_PAGE_SIZE } from '#src/tools/commentPagination/inputFields'
import {
  type ListCommentRepliesInput,
  listCommentRepliesInputSchema,
} from '#src/tools/listCommentReplies/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listCommentRepliesInputSchemaSuite } from '#test/cases/unit/tools/listCommentReplies/schema/inputSchema'

const cases = listCommentRepliesInputSchemaSuite.cases
const publicSchema = listCommentRepliesInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const parentCommentId = 'Parent-A_b.12'

describe('listCommentRepliesInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      parent: { parentCommentId },
      minimum: { parentCommentId, pageSize: 1 },
      maximum: { parentCommentId, pageSize: 100 },
      cursor: { cursor: 'comment-replies-page-2' },
      whitespaceCursor: { cursor: '  ' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(listCommentRepliesInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      empty: {},
      onlySize: { pageSize: 1 },
      mixed: { parentCommentId, cursor: 'next' },
      cursorWithSize: { cursor: 'next', pageSize: 1 },
      emptyParent: { parentCommentId: '' },
      blankParent: { parentCommentId: '  ' },
      leadingSpace: { parentCommentId: ' parent' },
      trailingSpace: { parentCommentId: 'parent ' },
      internalSpace: { parentCommentId: 'first second' },
      tab: { parentCommentId: 'first\tsecond' },
      nullParent: { parentCommentId: null },
      numberParent: { parentCommentId: 7 },
      zero: { parentCommentId, pageSize: 0 },
      overLimit: { parentCommentId, pageSize: 101 },
      fraction: { parentCommentId, pageSize: 1.5 },
      stringSize: { parentCommentId, pageSize: '1' },
      nullSize: { parentCommentId, pageSize: null },
      emptyCursor: { cursor: '' },
      nullCursor: { cursor: null },
      numberCursor: { cursor: 7 },
      firstPageOrder: { parentCommentId, order: 'time' },
      continuationOrder: { cursor: 'next', order: 'time' },
      unknownFirstPage: { parentCommentId, other: true },
      unknownContinuation: { cursor: 'next', other: true },
      nullInput: null,
      arrayInput: [],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(listCommentRepliesInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.explicitUndefined, {
      pageSize: { parentCommentId, pageSize: undefined },
      cursor: { parentCommentId, cursor: undefined },
      parent: { cursor: 'next', parentCommentId: undefined },
      continuationSize: { cursor: 'next', pageSize: undefined },
    }),
  )('$name', ({ data }) => {
    expect(listCommentRepliesInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.publicFields), () => {
    expect(DEFAULT_COMMENT_PAGE_SIZE).toBe(20)
    expect(publicSchema).toMatchObject({
      properties: {
        cursor: { minLength: 1 },
        pageSize: { minimum: 1, maximum: 100 },
      },
    })
    expect(publicSchema).toHaveProperty(
      'properties.parentCommentId.description',
      expect.stringContaining('list-comment-threads'),
    )
    expect(publicSchema).toHaveProperty(
      'properties.cursor.description',
      expect.stringContaining('nextCursor'),
    )
    expect(publicSchema).toHaveProperty(
      'properties.pageSize.description',
      expect.stringContaining(String(DEFAULT_COMMENT_PAGE_SIZE)),
    )
    expect(publicSchema).not.toHaveProperty('properties.pageSize.default')
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof listCommentRepliesInputSchema.parse>
    type Invalid =
      | { pageSize: number }
      | { parentCommentId: string; cursor: string }
      | { cursor: string; pageSize: number }
      | { parentCommentId: string; pageSize: undefined }
      | { parentCommentId: string; cursor: undefined }
      | { cursor: string; parentCommentId: undefined }
      | { cursor: string; pageSize: undefined }

    expectTypeOf<Parsed>().toExtend<ListCommentRepliesInput>()
    expectTypeOf<ListCommentRepliesInput>().toExtend<Parsed>()
    expectTypeOf<
      { parentCommentId: string; pageSize?: number } | { cursor: string }
    >().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
