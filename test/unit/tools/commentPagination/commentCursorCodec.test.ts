import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import {
  type CommentCursorPayload,
  decodeCommentCursor,
  encodeCommentCursor,
} from '#src/tools/commentPagination/commentCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { commentCursorCodecSuite } from '#test/cases/unit/tools/commentPagination/commentCursorCodec'

const cases = commentCursorCodecSuite.cases
const page = { version: 1, viewerChannelId: 'viewer-1', pageSize: 20, pageToken: 'next' } as const
const threads = { ...page, tool: 'list-comment-threads' } as const
const video = { ...threads, kind: 'video', videoId: '01234567890', order: 'relevance' } as const
const channel = {
  ...threads,
  kind: 'channel',
  channelId: 'UC0123456789012345678901',
  order: 'time',
} as const
const replies = { ...page, tool: 'list-comment-replies', parentCommentId: 'parent-1' } as const

/**
 * Encodes wire fixtures independently of payload validation.
 *
 * @param text - JSON text or raw bytes for a test cursor.
 * @returns The base64url representation without padding.
 */
const base64url = (text: string | Buffer): string => Buffer.from(text).toString('base64url')

describe('commentCursorCodec', () => {
  it.each(
    caseRows(cases.valid, {
      video: { ...video, pageSize: 1 },
      videoTime: { ...video, order: 'time' },
      channel: { ...channel, pageSize: 100 },
      replies: replies,
      opaqueToken: { ...replies, pageToken: ' +/日本語=\n' },
    } satisfies Record<string, CommentCursorPayload>),
  )('$name', ({ data }) => {
    const cursor = base64url(JSON.stringify(data))
    expect(encodeCommentCursor(data)).toBe(cursor)
    expect(decodeCommentCursor(cursor)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalid, {
      nullRoot: null,
      array: [],
      version: { ...replies, version: 2 },
      versionType: { ...replies, version: '1' },
      noViewer: { ...replies, viewerChannelId: undefined },
      nullViewer: { ...video, viewerChannelId: null },
      spaceViewer: { ...channel, viewerChannelId: 'viewer 1' },
      noSize: { ...replies, pageSize: undefined },
      zero: { ...video, pageSize: 0 },
      overLimit: { ...channel, pageSize: 101 },
      fraction: { ...replies, pageSize: 1.5 },
      stringSize: { ...video, pageSize: '20' },
      emptyToken: { ...video, pageToken: '' },
      missingToken: { ...replies, pageToken: undefined },
      wrongTool: { ...replies, tool: 'list-my-playlists' },
      wrongCommentTool: { ...video, tool: 'list-comment-replies' },
      missingKind: { ...video, kind: undefined },
      missingOrder: { ...channel, order: undefined },
      invalidOrder: { ...video, order: 'popular' },
      channelRelevance: { ...channel, order: 'relevance' },
      videoUrl: { ...video, videoId: 'https://youtu.be/01234567890' },
      missingVideo: { ...video, videoId: undefined },
      channelHandle: { ...channel, channelId: '@channel' },
      missingChannel: { ...channel, channelId: undefined },
      mixedTargets: { ...video, channelId: channel.channelId },
      replyKind: { ...replies, kind: 'video' },
      replyOrder: { ...replies, order: 'time' },
      missingParent: { ...replies, parentCommentId: undefined },
      emptyParent: { ...replies, parentCommentId: '' },
      spaceParent: { ...replies, parentCommentId: 'parent 1' },
      unknown: { ...channel, extra: true },
    }),
  )('$name', ({ data }) => {
    expect(() => encodeCommentCursor(data as CommentCursorPayload)).toThrow(ZodError)
    expect(decodeCommentCursor(base64url(JSON.stringify(data)))).toBeNull()
  })

  const replyJson = JSON.stringify(replies)
  const canonical = base64url(replyJson)
  const { parentCommentId, ...rest } = replies
  const reordered = { parentCommentId, ...rest }
  const invalidBytes = Buffer.from(replyJson)
  invalidBytes[invalidBytes.indexOf('next')] = 0xff

  it(caseTitle(cases.stableOrder), () => {
    expect(encodeCommentCursor(reordered)).toBe(canonical)
  })

  it.each(
    caseRows(cases.wire, {
      empty: '',
      alphabet: canonical + '/',
      padding: canonical + '=',
      tailBits: canonical.slice(0, -1) + '1',
      newline: canonical + '\n',
      invalidJson: base64url(replyJson.slice(0, -1)),
      jsonSpace: base64url(' ' + replyJson),
      duplicate: base64url(replyJson.replace('"version":1', '"version":2,"version":1')),
      reordered: base64url(JSON.stringify(reordered)),
      invalidUtf8: base64url(invalidBytes),
    }),
  )('$name', ({ data }) => {
    expect(decodeCommentCursor(data)).toBeNull()
  })
})
