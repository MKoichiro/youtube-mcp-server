import { describe, expect, it } from 'vitest'

import { parseCommentThreadsResponse } from '#src/youtubeDataApi/comments/parseCommentThreadsResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseCommentThreadsResponseSuite } from '#test/cases/unit/youtubeDataApi/comments/parseCommentThreadsResponse'

const cases = parseCommentThreadsResponseSuite.cases
const video = { kind: 'video', videoId: 'abcdefghijk' } as const
const channel = { kind: 'channel', channelId: 'UC' + 'a'.repeat(22) } as const
const token = ' +/次=\n'
const first = {
  id: 'thread-A',
  snippet: {
    channelId: channel.channelId,
    videoId: video.videoId,
    topLevelComment: { id: 'parent-A', snippet: { textDisplay: 'First' } },
  },
}
const second = {
  id: 'parent-B',
  snippet: {
    ...first.snippet,
    topLevelComment: { id: 'parent-B', snippet: { textDisplay: 'Second' } },
  },
}
const held = { snippet: { topLevelComment: { snippet: { moderationStatus: 'heldForReview' } } } }
const otherVideo = { ...second, snippet: { ...second.snippet, videoId: '12345678901' } }

describe('parseCommentThreadsResponse', () => {
  it(caseTitle(cases.order), () => {
    const input = { items: [second, held, first, second], nextPageToken: token }
    const result = parseCommentThreadsResponse(input, video)
    expect(result).toMatchObject({
      ok: true,
      data: {
        threads: [
          { threadId: 'parent-B', parentCommentId: 'parent-B', text: 'Second' },
          { threadId: 'thread-A', parentCommentId: 'parent-A', text: 'First' },
          { threadId: 'parent-B', parentCommentId: 'parent-B', text: 'Second' },
        ],
        nextPageToken: token,
      },
    })
  })

  it(caseTitle(cases.channel), () => {
    const result = parseCommentThreadsResponse({ items: [first, otherVideo] }, channel)
    expect(result).toMatchObject({
      ok: true,
      data: {
        threads: [
          { threadId: 'thread-A', parentCommentId: 'parent-A', videoId: video.videoId },
          {
            threadId: 'parent-B',
            parentCommentId: 'parent-B',
            videoId: otherVideo.snippet.videoId,
          },
        ],
        nextPageToken: null,
      },
    })
  })

  it.each(
    caseRows(cases.empty, {
      emptyFinal: { input: { items: [] }, expectedToken: null },
      filteredFinal: { input: { items: [held], nextPageToken: null }, expectedToken: null },
      emptyWithToken: { input: { items: [], nextPageToken: token }, expectedToken: token },
      filteredWithToken: { input: { items: [held], nextPageToken: token }, expectedToken: token },
    }),
  )('$name', ({ data: { input, expectedToken } }) => {
    expect(parseCommentThreadsResponse(input, video)).toStrictEqual({
      ok: true,
      data: { threads: [], nextPageToken: expectedToken },
    })
  })

  it.each(
    caseRows(cases.invalid, {
      nullResponse: { input: null, path: '$' },
      arrayResponse: { input: [], path: '$' },
      missingItems: { input: { nextPageToken: token }, path: '$.items' },
      invalidItems: { input: { items: {}, nextPageToken: token }, path: '$.items' },
      emptyToken: { input: { items: [first], nextPageToken: '' }, path: '$.nextPageToken' },
      numericToken: { input: { items: [held], nextPageToken: 0 }, path: '$.nextPageToken' },
      missingThreadId: {
        input: { items: [held, first, { snippet: second.snippet }], nextPageToken: token },
        path: '$.items.2.id',
      },
      emptyThreadId: {
        input: { items: [{ ...first, id: '' }] },
        path: '$.items.0.id',
      },
      whitespaceThreadId: {
        input: { items: [{ ...first, id: 'two IDs' }] },
        path: '$.items.0.id',
      },
      missingParentId: {
        input: {
          items: [
            held,
            first,
            { ...second, snippet: { ...second.snippet, topLevelComment: { snippet: {} } } },
          ],
          nextPageToken: token,
        },
        path: '$.items.2.snippet.topLevelComment.id',
      },
      unknownModerationStatus: {
        input: {
          items: [
            first,
            { snippet: { topLevelComment: { snippet: { moderationStatus: 'unknown' } } } },
          ],
        },
        path: '$.items.1.snippet.topLevelComment.snippet.moderationStatus',
      },
    }),
  )('$name', ({ data: { input, path } }) => {
    const result = parseCommentThreadsResponse(input, video)
    expect(result).toMatchObject({
      ok: false,
      error: { code: 3006, params: { details: [{ path }] } },
    })
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.targetMismatch, {
      video: { target: video, item: otherVideo },
      channel: {
        target: channel,
        item: { ...second, snippet: { ...second.snippet, channelId: 'UC' + 'b'.repeat(22) } },
      },
    }),
  )('$name', ({ data: { target, item } }) => {
    const result = parseCommentThreadsResponse(
      { items: [first, item], nextPageToken: token },
      target,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(result).not.toHaveProperty('data')
  })
})
