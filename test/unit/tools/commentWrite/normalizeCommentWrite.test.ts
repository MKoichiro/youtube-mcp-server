import { describe, expect, it } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { normalizeCommentWrite } from '#src/tools/commentWrite/normalizeCommentWrite'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { normalizeCommentWriteSuite } from '#test/cases/unit/tools/commentWrite/normalizeCommentWrite'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = normalizeCommentWriteSuite.cases
const videoId = '01234567890'
const expectedActiveChannelId = 'UC0123456789012345678901'
const video = 'https://www.youtube.com/watch?v=01234567890&t=90'
const text = '  First line\r\nSecond line\ne\u0301\t '
const input = { video, expectedActiveChannelId }
const target = { videoId, expectedActiveChannelId }
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const parent = { threadId, commentType: 'topLevel', commentId: parentCommentId } as const
const reply = { threadId, commentType: 'reply', commentId: 'reply-3' } as const

describe('normalizeCommentWrite', () => {
  it(caseTitle(cases.post), () => {
    const result = normalizeCommentWrite({ operation: 'post', input: { ...input, text } })

    expect(result).toStrictEqual(success({ operation: 'post', requestedTarget: target, text }))
  })

  it(caseTitle(cases.reply), () => {
    const result = normalizeCommentWrite({
      operation: 'reply',
      input: { video: videoId, expectedActiveChannelId, threadId, parentCommentId, text },
    })

    expect(result).toStrictEqual(
      success({
        operation: 'reply',
        requestedTarget: { ...target, threadId, parentCommentId },
        text,
      }),
    )
  })

  it.each(caseRows(cases.update, { parent, reply }))('$name', ({ data: comment }) => {
    const result = normalizeCommentWrite({
      operation: 'update',
      input: { ...input, ...comment, text },
    })

    expect(result).toStrictEqual(
      success({ operation: 'update', requestedTarget: { ...target, ...comment }, text }),
    )
  })

  it.each(caseRows(cases.delete, { parent, reply }))('$name', ({ data: comment }) => {
    const result = normalizeCommentWrite({
      operation: 'delete',
      input: { ...input, ...comment },
    })

    expect(result).toStrictEqual(
      success({ operation: 'delete', requestedTarget: { ...target, ...comment } }),
    )
  })

  it.each(
    caseRows(cases.invalidVideo, {
      host: { video: 'https://example.org/watch?v=01234567890', name: EN.INPUT_UNSUPPORTED_HOST },
      shortId: { video: 'https://youtu.be/123', name: EN.INPUT_INVALID_VIDEO_ID },
    }),
  )('$name', ({ data }) => {
    const result = normalizeCommentWrite({
      operation: 'reply',
      input: { video: data.video, expectedActiveChannelId, threadId, parentCommentId, text },
    })

    expect(expectFailureResult(result).name).toBe(data.name)
    expect(result).not.toHaveProperty('data')
  })
})
