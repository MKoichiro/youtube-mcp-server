import { strictEqual } from 'node:assert'
import { rename } from 'node:fs/promises'

import { YTF } from './youtube.ts'

const parentId = 'parent-question'

/**
 * Deliver the prepared response after applying any channel selection staged by the parent.
 * This places the switch after the request with the previous viewer's OAuth token and before
 * the handler's final verification of the selected channel.
 *
 * @param recordPath - Synthetic credential file read by the built server.
 * @param response - Page fetched for the viewer who issued the request.
 * @returns The prepared Google response.
 * @throws If the staged record cannot be moved into place.
 */
const deliverPage = async (recordPath: string, response: Response): Promise<Response> => {
  try {
    await rename(recordPath + '.next', recordPath)
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw error
    }
  }
  return response
}

/**
 * Serve comment pages through the Google SDK used by the built server.
 *
 * @param url - URL passed to the SDK fetch implementation.
 * @param options - HTTP method and authorization prepared by the SDK.
 * @param recordPath - Synthetic credential file shared with the parent test.
 * @returns A comment response, or undefined for endpoints covered by other fixtures.
 * @throws If the request uses an unexpected grant, target, or page token.
 */
export const commentListingResponse = (
  url: URL,
  options: RequestInit | undefined,
  recordPath: string,
): Promise<Response> | Response | undefined => {
  const threads = url.pathname === '/youtube/v3/commentThreads'
  if (
    url.origin !== 'https://youtube.googleapis.com' ||
    (!threads && url.pathname !== '/youtube/v3/comments')
  ) {
    return undefined
  }

  strictEqual(options?.method ?? 'GET', 'GET')
  strictEqual(new Headers(options?.headers).get('authorization'), 'Bearer playlist-test-write')
  const query = url.searchParams
  strictEqual(query.has('key'), false)
  strictEqual(query.get('textFormat'), 'plainText')
  const token = query.get('pageToken')
  if (threads) {
    if (query.get('videoId') === YTF.VIDEO_ID.HTTP_403) {
      return Response.json({ error: { errors: [{ reason: 'commentsDisabled' }] } }, { status: 403 })
    }
    strictEqual(query.get('videoId'), YTF.VIDEO_ID.DEFAULT)
    strictEqual(query.get('order'), 'relevance')
    strictEqual(query.get('moderationStatus'), 'published')
    strictEqual(query.get('maxResults'), '2')
    if (token === 'threads-last') {
      return deliverPage(recordPath, Response.json({ items: [] }))
    }
    strictEqual(token, null)
    const thread = {
      id: 'thread-distinct-from-parent',
      snippet: {
        videoId: YTF.VIDEO_ID.DEFAULT,
        totalReplyCount: 2,
        topLevelComment: {
          id: parentId,
          snippet: { textDisplay: 'A question', likeCount: 7, viewerRating: 'like' },
        },
      },
    }
    return deliverPage(
      recordPath,
      Response.json({ items: [thread], nextPageToken: 'threads-last' }),
    )
  }

  strictEqual(query.get('parentId'), parentId)
  strictEqual(query.get('maxResults'), '1')
  if (token === 'replies-held') {
    const held = { snippet: { moderationStatus: 'heldForReview', textDisplay: 'Private draft' } }
    return deliverPage(recordPath, Response.json({ items: [held], nextPageToken: 'replies-last' }))
  }
  if (token !== null && token !== 'replies-last') {
    throw new Error('Unexpected reply page token.')
  }
  const first = token === null
  const reply = {
    id: first ? 'reply-first' : 'reply-last',
    snippet: {
      parentId,
      textDisplay: first ? 'First answer' : 'Last answer',
      likeCount: 1,
      viewerRating: 'none',
    },
  }
  return deliverPage(
    recordPath,
    Response.json({
      items: [reply],
      ...(first ? { nextPageToken: 'replies-held' } : {}),
    }),
  )
}
