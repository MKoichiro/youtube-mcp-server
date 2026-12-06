import { assert, describe, expect, it } from 'vitest'

import { encodeCommentCursor } from '#src/tools/commentPagination/commentCursorCodec'
import {
  checkCommentCursorViewer,
  resolveCommentRepliesPageRequest,
  resolveCommentThreadsPageRequest,
} from '#src/tools/commentPagination/resolveCommentPageRequest'
import { caseRows } from '#test/cases/helpers'
import { resolveCommentPageRequestSuite } from '#test/cases/unit/tools/commentPagination/resolveCommentPageRequest'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = resolveCommentPageRequestSuite.cases
const videoId = '01234567890'
const channelId = 'UC' + 'a'.repeat(22)
const viewerChannelId = 'UC' + 'b'.repeat(22)
const parentCommentId = 'Parent-0.a_b'
const handle = '@日本語'
const pageToken = ' +/次=\n'
const video = { kind: 'video', videoId, order: 'time' } as const
const channel = { kind: 'channel', channelId, order: 'time' } as const
const pendingHandle = { kind: 'handle', handle, order: 'time' } as const
const saved = { version: 1, viewerChannelId, pageToken } as const
const threads = { ...saved, tool: 'list-comment-threads' } as const
const reply = { ...saved, tool: 'list-comment-replies', parentCommentId, pageSize: 1 } as const

describe('resolveCommentThreadsPageRequest', () => {
  it.each(
    caseRows(cases.firstThreads, {
      video: { input: { video: videoId }, request: { ...video, pageSize: 20 } },
      videoUrl: {
        input: { video: 'https://youtu.be/' + videoId, order: 'relevance', pageSize: 1 },
        request: { ...video, order: 'relevance', pageSize: 1 },
      },
      videoMaximum: {
        input: { video: videoId, order: 'time', pageSize: 100 },
        request: { ...video, pageSize: 100 },
      },
      channel: { input: { channel: channelId }, request: { ...channel, pageSize: 20 } },
      channelUrl: {
        input: {
          channel: 'https://www.youtube.com/channel/' + channelId + '/videos',
          order: 'time',
          pageSize: 1,
        },
        request: { ...channel, pageSize: 1 },
      },
      handle: {
        input: { channel: handle, pageSize: 100 },
        request: { ...pendingHandle, pageSize: 100 },
      },
      handleUrl: {
        input: { channel: 'https://youtube.com/' + encodeURIComponent(handle) + '/playlists' },
        request: { ...pendingHandle, pageSize: 20 },
      },
    } as const),
  )('$name', ({ data }) => {
    expect(resolveCommentThreadsPageRequest(data.input)).toStrictEqual({
      ok: true,
      data: { request: data.request },
    })
  })

  it.each(
    caseRows(cases.invalidReference, {
      rawVideo: { input: { video: 'bad' }, name: 'INPUT_INVALID_VIDEO', code: 2001 },
      protocol: {
        input: { video: 'ftp://youtube.com/watch?v=' + videoId },
        name: 'INPUT_UNSUPPORTED_PROTOCOL',
        code: 2002,
      },
      host: {
        input: { video: 'https://example.com/watch?v=' + videoId },
        name: 'INPUT_UNSUPPORTED_HOST',
        code: 2003,
      },
      path: {
        input: { video: 'https://youtube.com/other' },
        name: 'INPUT_UNSUPPORTED_URL',
        code: 2004,
      },
      videoId: {
        input: { video: 'https://youtube.com/watch?v=x' },
        name: 'INPUT_INVALID_VIDEO_ID',
        code: 2005,
      },
      channel: {
        input: { channel: '@bad handle' },
        name: 'INPUT_INVALID_CHANNEL_REFERENCE',
        code: 2009,
      },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(resolveCommentThreadsPageRequest(data.input))
    expect(error).toMatchObject({ name: data.name, code: data.code })
  })
})

describe('resolveCommentRepliesPageRequest', () => {
  it.each(
    caseRows(cases.firstReplies, {
      defaultSize: { input: { parentCommentId }, size: 20 },
      minimum: { input: { parentCommentId, pageSize: 1 }, size: 1 },
      maximum: { input: { parentCommentId, pageSize: 100 }, size: 100 },
    }),
  )('$name', ({ data }) => {
    expect(resolveCommentRepliesPageRequest(data.input)).toStrictEqual({
      ok: true,
      data: { request: { parentCommentId, pageSize: data.size } },
    })
  })
})

describe('comment page continuation', () => {
  const videoCursor = encodeCommentCursor({ ...threads, ...video, pageSize: 1 })
  const repliesCursor = encodeCommentCursor(reply)

  it.each(
    caseRows(cases.continuation, {
      videoTime: {
        resolve: resolveCommentThreadsPageRequest,
        cursor: videoCursor,
        request: { ...video, pageSize: 1, pageToken },
      },
      videoRelevance: {
        resolve: resolveCommentThreadsPageRequest,
        cursor: encodeCommentCursor({ ...threads, ...video, order: 'relevance', pageSize: 100 }),
        request: { ...video, order: 'relevance', pageSize: 100, pageToken },
      },
      channel: {
        resolve: resolveCommentThreadsPageRequest,
        cursor: encodeCommentCursor({ ...threads, ...channel, pageSize: 20 }),
        request: { ...channel, pageSize: 20, pageToken },
      },
      replies: {
        resolve: resolveCommentRepliesPageRequest,
        cursor: repliesCursor,
        request: { parentCommentId, pageSize: 1, pageToken },
      },
    }),
  )('$name', ({ data }) => {
    const result = data.resolve({ cursor: data.cursor })
    assert(result.ok)
    expect(result.data).toStrictEqual({
      request: data.request,
      cursorViewerChannelId: viewerChannelId,
    })
    expect(
      checkCommentCursorViewer(result.data.cursorViewerChannelId, viewerChannelId),
    ).toStrictEqual({ ok: true, data: undefined })
    expect(
      expectFailureResult(checkCommentCursorViewer(result.data.cursorViewerChannelId, channelId))
        .code,
    ).toBe(2010)
  })

  const unknownVersionThreads = Buffer.from(
    JSON.stringify({ ...threads, ...video, pageSize: 1, version: 2 }),
  ).toString('base64url')
  const unknownVersionReplies = Buffer.from(JSON.stringify({ ...reply, version: 2 })).toString(
    'base64url',
  )
  it.each(
    caseRows(cases.invalidCursor, {
      malformedThreads: { resolve: resolveCommentThreadsPageRequest, cursor: 'bad!' },
      malformedReplies: { resolve: resolveCommentRepliesPageRequest, cursor: 'bad!' },
      versionThreads: { resolve: resolveCommentThreadsPageRequest, cursor: unknownVersionThreads },
      versionReplies: { resolve: resolveCommentRepliesPageRequest, cursor: unknownVersionReplies },
      wrongThreads: { resolve: resolveCommentThreadsPageRequest, cursor: repliesCursor },
      wrongReplies: { resolve: resolveCommentRepliesPageRequest, cursor: videoCursor },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(data.resolve({ cursor: data.cursor }))
    expect(error).toMatchObject({ name: 'INPUT_INVALID_COMMENT_CURSOR', code: 2010 })
  })
})

describe('checkCommentCursorViewer', () => {
  it.each(
    caseRows(cases.viewer, {
      first: { savedViewer: undefined, current: viewerChannelId, matches: true },
      same: { savedViewer: viewerChannelId, current: viewerChannelId, matches: true },
      different: { savedViewer: viewerChannelId, current: channelId, matches: false },
    }),
  )('$name', ({ data }) => {
    const result = checkCommentCursorViewer(data.savedViewer, data.current)
    if (data.matches) {
      expect(result).toStrictEqual({ ok: true, data: undefined })
    } else {
      expect(expectFailureResult(result)).toMatchObject({
        name: 'INPUT_INVALID_COMMENT_CURSOR',
        code: 2010,
      })
    }
  })
})
