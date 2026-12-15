import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type CommentThreadsPageRequest,
  createCommentRepliesListParams,
  createCommentThreadsListParams,
} from '#src/youtubeDataApi/comments/createCommentListParams'
import { caseTitle } from '#test/cases/helpers'
import { createCommentListParamsSuite } from '#test/cases/unit/youtubeDataApi/comments/createCommentListParams'

const cases = createCommentListParamsSuite.cases
const video = { kind: 'video', videoId: 'abcdefghijk' } as const
const channel = { kind: 'channel', channelId: 'UC' + 'a'.repeat(22) } as const
const pageToken = ' +/次=\n'

const commonParams = {
  part: ['snippet'],
  textFormat: 'plainText',
  moderationStatus: 'published',
  fields:
    'nextPageToken,items(id,snippet(videoId,channelId,totalReplyCount,topLevelComment(id,' +
    'snippet(moderationStatus,textDisplay,textOriginal,imageUrl,publishedAt,updatedAt,' +
    'likeCount,viewerRating,authorDisplayName,authorChannelId/value,authorChannelUrl,channelId))))',
}

describe('createCommentThreadsListParams', () => {
  it(caseTitle(cases.firstVideo), () => {
    expect(
      createCommentThreadsListParams({ ...video, order: 'relevance', pageSize: 1 }),
    ).toStrictEqual({
      ...commonParams,
      videoId: video.videoId,
      order: 'relevance',
      maxResults: 1,
    })
  })

  it(caseTitle(cases.nextVideo), () => {
    expect(
      createCommentThreadsListParams({ ...video, order: 'time', pageSize: 100, pageToken }),
    ).toStrictEqual({
      ...commonParams,
      videoId: video.videoId,
      order: 'time',
      maxResults: 100,
      pageToken,
    })
  })

  it(caseTitle(cases.firstChannel), () => {
    expect(
      createCommentThreadsListParams({ ...channel, order: 'time', pageSize: 20 }),
    ).toStrictEqual({
      ...commonParams,
      allThreadsRelatedToChannelId: channel.channelId,
      order: 'time',
      maxResults: 20,
    })
  })

  it(caseTitle(cases.nextChannel), () => {
    expect(
      createCommentThreadsListParams({ ...channel, order: 'time', pageSize: 100, pageToken }),
    ).toStrictEqual({
      ...commonParams,
      allThreadsRelatedToChannelId: channel.channelId,
      order: 'time',
      maxResults: 100,
      pageToken,
    })
  })

  it(caseTitle(cases.allowedOrders), () => {
    type VideoRequest = Extract<CommentThreadsPageRequest, { kind: 'video' }>
    type ChannelRequest = Extract<CommentThreadsPageRequest, { kind: 'channel' }>
    expectTypeOf<VideoRequest['order']>().toEqualTypeOf<'time' | 'relevance'>()
    expectTypeOf<ChannelRequest['order']>().toEqualTypeOf<'time'>()
  })
})

describe('createCommentRepliesListParams', () => {
  const replyParams = {
    part: ['snippet'],
    textFormat: 'plainText',
    fields:
      'nextPageToken,items(id,snippet(parentId,moderationStatus,textDisplay,textOriginal,' +
      'imageUrl,publishedAt,updatedAt,likeCount,viewerRating,authorDisplayName,' +
      'authorChannelId/value,authorChannelUrl,channelId))',
  }

  it(caseTitle(cases.firstReplies), () => {
    expect(
      createCommentRepliesListParams({ parentCommentId: 'parent-A', pageSize: 1 }),
    ).toStrictEqual({
      ...replyParams,
      parentId: 'parent-A',
      maxResults: 1,
    })
  })

  it(caseTitle(cases.nextReplies), () => {
    expect(
      createCommentRepliesListParams({ parentCommentId: 'parent-B', pageSize: 100, pageToken }),
    ).toStrictEqual({
      ...replyParams,
      parentId: 'parent-B',
      maxResults: 100,
      pageToken,
    })
  })
})
