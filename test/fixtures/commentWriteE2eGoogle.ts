import { deepStrictEqual, strictEqual } from 'node:assert'
import { once } from 'node:events'
import { rename, writeFile } from 'node:fs/promises'

import { YTF } from './youtube.ts'

export const postingChannel = 'UC0123456789012345678901'
export const secondChannel = 'UCabcdefghijklmnopqrstuv'
export const parentText = '  fixture-question\nSecond line  '
export const replyText = 'fixture-answer'
export const returnedReply = 'fixture-returned-answer'

const videoId = YTF.VIDEO_ID.DEFAULT
const authorChannelId = { value: postingChannel }
const parent = {
  id: 'parent-A',
  snippet: { authorChannelId, textOriginal: parentText, textDisplay: parentText },
}
const thread = { id: 'thread-A', snippet: { videoId, topLevelComment: parent } }
const reply = {
  id: 'reply-A',
  snippet: {
    authorChannelId,
    parentId: parent.id,
    textOriginal: returnedReply,
    moderationStatus: 'heldForReview',
  },
}

/**
 * Hold a submitted request until cancellation reaches the Google SDK.
 *
 * @param signal - Signal supplied to the fixture fetch implementation.
 * @param recordPath - File prefix watched by the test client.
 * @returns Never resolves. Rejects after the cancellation marker is written.
 */
const waitForCancellation = async (signal: AbortSignal, recordPath: string): Promise<never> => {
  await writeFile(recordPath + '.started', '', { flag: 'wx' })
  if (!signal.aborted) {
    await once(signal, 'abort')
  }
  await writeFile(recordPath + '.aborted', '', { flag: 'wx' })
  throw new DOMException('Comment write cancelled.', 'AbortError')
}

/**
 * Serve the built server's API-key lookups and OAuth requests at the Google SDK fetch boundary.
 *
 * @param url - URL from the Google SDK.
 * @param init - Method, credentials, body and cancellation signal.
 * @param recordPath - Synthetic credential record and prefix for test markers.
 * @returns A fixture response, or undefined for token refresh handled by the shared fixture.
 * @throws On an unexpected request or a simulated lost or cancelled response.
 */
export const commentWriteResponse = (
  url: URL,
  init: RequestInit | undefined,
  recordPath: string,
): Response | Promise<Response> | undefined => {
  if (url.origin !== 'https://youtube.googleapis.com') {
    return undefined
  }
  const query = url.searchParams
  const authorization = new Headers(init?.headers).get('authorization')
  if (url.pathname === '/youtube/v3/channels') {
    strictEqual(init?.method, 'GET')
    strictEqual(authorization, null)
    strictEqual(query.get('key'), YTF.API_KEY.DUMMY)
    const ids = query.getAll('id')
    // Only the second batch of a 51-channel listing fails.
    if (ids.length === 1 && ids[0] === secondChannel) {
      return Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 })
    }
    return Response.json({
      items: ids.toReversed().map((id) => ({ id, snippet: { title: 'Public ' + id } })),
    })
  }

  strictEqual(authorization, 'Bearer playlist-test-write')
  strictEqual(query.has('key'), false)
  if (url.pathname === '/youtube/v3/commentThreads') {
    if (init?.method === 'GET') {
      const id = query.get('id')
      if (id === 'thread-other') {
        const other = {
          ...parent,
          id: 'parent-other',
          snippet: { authorChannelId: { value: secondChannel } },
        }
        return Response.json({ items: [{ id, snippet: { videoId, topLevelComment: other } }] })
      }
      if (id === 'thread-switch') {
        const response = Response.json({ items: [{ ...thread, id }] })
        return rename(recordPath + '.next', recordPath).then(() => response)
      }
      if (id === null) {
        strictEqual(query.get('videoId'), videoId)
      } else {
        strictEqual(id, thread.id)
      }
      return Response.json({ items: [thread] })
    }
    strictEqual(init?.method, 'POST')
    if (typeof init.body !== 'string') {
      throw new Error('Missing parent comment body.')
    }
    const body = JSON.parse(init.body) as { snippet: { videoId: string } }
    const target = body.snippet.videoId
    deepStrictEqual(body, {
      snippet: { videoId: target, topLevelComment: { snippet: { textOriginal: parentText } } },
    })
    switch (target) {
      case YTF.VIDEO_ID.DEFAULT:
        return Response.json(thread)
      case YTF.VIDEO_ID.HTTP_403:
        return Response.json(
          { error: { errors: [{ reason: 'commentsDisabled' }] } },
          { status: 403 },
        )
      case YTF.VIDEO_ID.MISSING:
        throw new TypeError('fixture-private-transport-error')
      case YTF.VIDEO_ID.LONG:
        if (!init.signal) {
          throw new Error('Missing cancellation signal.')
        }
        return waitForCancellation(init.signal, recordPath)
    }
  }

  strictEqual(url.pathname, '/youtube/v3/comments')
  switch (init?.method) {
    case 'GET':
      if (query.has('id')) {
        strictEqual(query.get('id'), reply.id)
      } else {
        strictEqual(query.get('parentId'), parent.id)
      }
      return Response.json({ items: [reply] })
    case 'POST':
      if (typeof init.body !== 'string') {
        throw new Error('Missing reply body.')
      }
      deepStrictEqual(JSON.parse(init.body), {
        snippet: { parentId: parent.id, textOriginal: replyText },
      })
      return Response.json(reply)
    case 'PUT': {
      if (typeof init.body !== 'string') {
        throw new Error('Missing edit body.')
      }
      const body = JSON.parse(init.body) as { id: string }
      const target = body.id === parent.id ? parent : reply
      const textOriginal = 'fixture-edit-' + target.id
      deepStrictEqual(body, { id: target.id, snippet: { textOriginal } })
      return Response.json({ id: target.id, snippet: { ...target.snippet, textOriginal } })
    }
    case 'DELETE':
      return new Response(null, { status: 204 })
    default:
      throw new Error('Unexpected comment request.')
  }
}
