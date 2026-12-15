import { describe, expect, it } from 'vitest'

import { parseCommentThreadRow } from '#src/youtubeDataApi/comments/parseCommentThreadRow'
import { caseRows } from '#test/cases/helpers'
import { parseCommentThreadRowSuite } from '#test/cases/unit/youtubeDataApi/comments/parseCommentThreadRow'

const cases = parseCommentThreadRowSuite.cases
const videoId = 'abcdefghijk'
const parentId = 'parent-1'
const ownerId = 'UC' + 'a'.repeat(22)
const otherId = 'UC' + 'b'.repeat(22)
const video = { kind: 'video', videoId } as const
const channel = { kind: 'channel', channelId: ownerId } as const
const comment = { textDisplay: 'Question', authorChannelId: { value: otherId } }
const parent = { id: parentId, snippet: comment }
const thread = { videoId, topLevelComment: parent }
const itemIndex = 2

describe('parseCommentThreadRow', () => {
  it.each(
    caseRows(cases.public, {
      matching: {
        snippet: {
          ...thread,
          channelId: ownerId,
          totalReplyCount: 2,
          topLevelComment: { ...parent, snippet: { ...comment, channelId: ownerId } },
        },
        target: video,
        owner: ownerId,
        count: 2,
      },
      commentOwner: {
        snippet: {
          ...thread,
          totalReplyCount: 0,
          topLevelComment: { ...parent, snippet: { ...comment, channelId: ownerId } },
        },
        target: channel,
        owner: ownerId,
        count: 0,
      },
      threadOwner: {
        snippet: { ...thread, channelId: ownerId, totalReplyCount: null },
        target: channel,
        owner: ownerId,
        count: null,
      },
      missingOwner: { snippet: thread, target: channel, owner: null, count: null },
    }),
  )('$name', ({ data: { snippet, target, owner, count } }) => {
    const result = parseCommentThreadRow({ id: 'thread-2', snippet }, target, itemIndex)
    expect(result).toMatchObject({
      ok: true,
      data: {
        threadId: 'thread-2',
        parentCommentId: parentId,
        videoId,
        videoChannelId: owner,
        totalReplyCount: count,
        text: 'Question',
        authorChannelId: otherId,
      },
    })
  })

  it.each(
    caseRows(cases.excluded, { held: 'heldForReview', spam: 'likelySpam', rejected: 'rejected' }),
  )('$name', ({ data: moderationStatus }) => {
    const item = { snippet: { topLevelComment: { snippet: { moderationStatus } } } }
    expect(parseCommentThreadRow(item, video, itemIndex)).toStrictEqual({ ok: true, data: null })
  })

  it.each(
    caseRows(cases.invalid, {
      missingParent: { snippet: { videoId }, path: 'snippet.topLevelComment' },
      missingCommentSnippet: {
        snippet: { videoId, topLevelComment: { id: parentId } },
        path: 'snippet.topLevelComment.snippet',
      },
      unknownStatus: {
        snippet: {
          ...thread,
          topLevelComment: { ...parent, snippet: { moderationStatus: 'unknown' } },
        },
        path: 'snippet.topLevelComment.snippet.moderationStatus',
      },
      invalidAttribute: {
        snippet: { ...thread, topLevelComment: { ...parent, snippet: { likeCount: '1' } } },
        path: 'snippet.topLevelComment.snippet.likeCount',
      },
      missingId: {
        snippet: { ...thread, topLevelComment: { snippet: comment } },
        path: 'snippet.topLevelComment.id',
      },
      emptyId: {
        snippet: { ...thread, topLevelComment: { ...parent, id: '' } },
        path: 'snippet.topLevelComment.id',
      },
      multipleIds: {
        snippet: { ...thread, topLevelComment: { ...parent, id: 'two IDs' } },
        path: 'snippet.topLevelComment.id',
      },
      missingVideo: { snippet: { topLevelComment: parent }, path: 'snippet.videoId' },
      invalidVideo: { snippet: { ...thread, videoId: '?' }, path: 'snippet.videoId' },
      invalidOwner: { snippet: { ...thread, channelId: '?' }, path: 'snippet.channelId' },
      negativeCount: {
        snippet: { ...thread, totalReplyCount: -1 },
        path: 'snippet.totalReplyCount',
      },
      fractionalCount: {
        snippet: { ...thread, totalReplyCount: 0.5 },
        path: 'snippet.totalReplyCount',
      },
    }),
  )('$name', ({ data: { snippet, path } }) => {
    const result = parseCommentThreadRow({ id: 'thread-2', snippet }, video, itemIndex)
    expect(result).toMatchObject({
      ok: false,
      error: { code: 3006, params: { details: [{ path: '$.items.2.' + path }] } },
    })
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.mismatch, {
      owners: {
        snippet: {
          ...thread,
          channelId: otherId,
          topLevelComment: { ...parent, snippet: { ...comment, channelId: ownerId } },
        },
        target: video,
      },
      video: { snippet: { ...thread, videoId: 'zzzzzzzzzzz' }, target: video },
      commentChannel: {
        snippet: {
          ...thread,
          topLevelComment: { ...parent, snippet: { ...comment, channelId: otherId } },
        },
        target: channel,
      },
      threadChannel: { snippet: { ...thread, channelId: otherId }, target: channel },
    }),
  )('$name', ({ data: { snippet, target } }) => {
    const result = parseCommentThreadRow({ id: 'thread-2', snippet }, target, itemIndex)
    expect(result).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(result).not.toHaveProperty('data')
  })
})
