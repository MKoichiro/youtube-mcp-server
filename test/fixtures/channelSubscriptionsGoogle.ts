import { ok, strictEqual } from 'node:assert'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'

import { YTF } from './youtube.ts'

export const personal = 'UC0000000000000000000001'
export const work = 'UC0000000000000000000002'
export const target = 'UCabcdefghijklmnopqrstuv'
export const other = 'UC0000000000000000000003'
export const pendingTarget = 'UC0000000000000000000004'

/**
 * Wait until a cancellation reaches the upstream SDK before recording completion.
 *
 * @param signal - Signal on the YouTube request.
 * @param path - Marker prefix for this particular cancellation.
 * @returns A promise that rejects on cancellation after recording the abort.
 */
const pending = async (signal: AbortSignal, path: string): Promise<never> => {
  await writeFile(path + '.started', '', { flag: 'wx' })
  if (!signal.aborted) {
    await once(signal, 'abort')
  }
  await writeFile(path + '.aborted', '', { flag: 'wx' })
  throw new DOMException('fixture-upstream-abort', 'AbortError')
}

/**
 * Build a subscription whose ID, timestamp and count differ from the channel details.
 *
 * @param subscriber - Selected subscriber ID.
 * @param channelId - Subscription destination.
 * @returns A row with both subscriber identifiers populated.
 */
const subscription = (subscriber: string, channelId: string) => ({
  id: 'fixture-subscription-' + channelId,
  snippet: {
    channelId: subscriber,
    resourceId: { kind: 'youtube#channel', channelId },
    publishedAt: '2023-05-01T00:00:00Z',
    description: 'fixture-subscription-description',
  },
  subscriberSnippet: { channelId: subscriber, title: 'fixture-subscriber' },
  contentDetails: { totalItemCount: 12, newItemCount: 1 },
})

/**
 * Supply responses for search, channel details and subscriptions at the Google SDK boundary.
 *
 * @param url - Outgoing Google URL.
 * @param init - HTTP method, authorization and cancellation signal supplied to fetch.
 * @param recordPath - Path used to signal when the client can cancel a call.
 * @returns A simulated response, a pending fetch or undefined for the shared token endpoint.
 * @throws On unexpected credentials, methods or targets, or a simulated network failure.
 */
export const channelSubscriptionsResponse = (
  url: URL,
  init: RequestInit | undefined,
  recordPath: string,
): Response | Promise<Response> | undefined => {
  if (url.origin !== 'https://youtube.googleapis.com') {
    return undefined
  }
  strictEqual(init?.method, 'GET')
  const query = url.searchParams
  const authorization = new Headers(init.headers).get('authorization')
  const mine = query.get('mine') === 'true'
  if (mine) {
    strictEqual(query.has('key'), false)
    ok(
      authorization === 'Bearer playlist-test-access' ||
        authorization === 'Bearer playlist-test-write',
    )
  } else {
    strictEqual(authorization, null)
    strictEqual(query.get('key'), YTF.API_KEY.DUMMY)
  }
  const subscriber = authorization === 'Bearer playlist-test-access' ? personal : work
  if (url.pathname === '/youtube/v3/search') {
    strictEqual(mine, false)
    return Response.json({ items: [{ id: { kind: 'youtube#channel', channelId: target } }] })
  }
  if (url.pathname === '/youtube/v3/channels') {
    if (mine) {
      return Response.json({
        items: [
          {
            id: subscriber,
            status: { longUploadsStatus: 'allowed' },
            contentDetails: { relatedPlaylists: { likes: 'fixture-likes' } },
          },
        ],
      })
    }
    const handle = query.get('forHandle')
    if (handle === '@fixture-wait') {
      ok(init.signal)
      return pending(init.signal, recordPath + '.handle')
    }
    if (handle === '@fixture-offline') {
      throw new TypeError('fixture-network-failure')
    }
    if (handle === '@fixture-missing') {
      return Response.json({ items: [] })
    }
    const id = handle === '@fixture-walk' ? target : query.get('id')
    ok(id === target || id === other)
    if (query.getAll('part').join(',') === 'id') {
      return Response.json({ items: [{ id }] })
    }
    return Response.json({
      items: [
        {
          id,
          snippet: {
            title: 'Walks',
            publishedAt: '2012-01-01T00:00:00Z',
            description: 'fixture-channel-description',
          },
          statistics: { videoCount: '8', hiddenSubscriberCount: true, subscriberCount: '500' },
          localizations: { ja: { title: '散歩', description: '京都の散歩' } },
          brandingSettings: { channel: { unsubscribedTrailer: '01234567890' } },
        },
      ],
    })
  }
  strictEqual(url.pathname, '/youtube/v3/subscriptions')
  strictEqual(mine, true)
  const ids = query.get('forChannelId')
  const token = query.get('pageToken')
  if (ids === target + ',' + pendingTarget) {
    if (token === null) {
      return Response.json({
        items: [subscription(subscriber, target)],
        nextPageToken: 'fixture-next-check',
      })
    }
    strictEqual(token, 'fixture-next-check')
    ok(init.signal)
    return pending(init.signal, recordPath + '.check')
  }
  if (ids !== null) {
    strictEqual(token, null)
    strictEqual(ids, target)
    return Response.json({ items: subscriber === work ? [subscription(work, target)] : [] })
  }
  strictEqual(query.get('order'), 'unread')
  strictEqual(query.get('maxResults'), '1')
  ok(token === null || token === 'fixture-page-two')
  const first = subscriber === work && token === null
  return Response.json({
    items: [subscription(subscriber, first ? target : other)],
    pageInfo: { totalResults: subscriber === work ? 2 : 1, resultsPerPage: 1 },
    nextPageToken: first ? 'fixture-page-two' : undefined,
  })
}
