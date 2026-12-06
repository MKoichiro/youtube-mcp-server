import { deepStrictEqual } from 'node:assert'
import { once } from 'node:events'
import { appendFile, writeFile } from 'node:fs/promises'

import { YTF } from '#test/fixtures/youtube'

const playlistId = 'PL-move'

/**
 * Serve the ownership, entry lookup and update requests of the move E2E tests.
 *
 * @param url - URL sent by the Google SDK.
 * @param init - HTTP method, authorization, update body and cancellation signal.
 * @param recordPath - Isolated file prefix for submitted bodies and cancellation markers.
 * @returns A fixture response, or undefined to use the existing Google fixture.
 * @throws If the request is unexpected or the selected entry simulates a lost or aborted response.
 */
export const movePlaylistItemResponse = (
  url: URL,
  init: RequestInit | undefined,
  recordPath: string,
): Response | Promise<Response> | undefined => {
  if (url.origin !== 'https://youtube.googleapis.com') {
    return undefined
  }
  deepStrictEqual(new Headers(init?.headers).get('authorization'), 'Bearer playlist-test-write')
  deepStrictEqual(url.searchParams.has('key'), false)
  const query = url.searchParams
  if (url.pathname === '/youtube/v3/playlists' && init?.method === 'GET') {
    deepStrictEqual(query.get('mine'), 'true')
    return Response.json({ items: [{ id: playlistId, contentDetails: { itemCount: 4 } }] })
  }
  if (url.pathname !== '/youtube/v3/playlistItems') {
    return undefined
  }

  if (init?.method === 'GET') {
    const id = query.get('id')
    const resourceId = { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT }
    return Response.json({ items: [{ id, snippet: { playlistId, resourceId } }] })
  }
  if (init?.method !== 'PUT' || typeof init.body !== 'string') {
    throw new Error('Expected a playlist item update body.')
  }
  const body = JSON.parse(init.body) as { id: string }
  return (async () => {
    await appendFile(recordPath + '.puts', JSON.stringify(body) + '\n')
    switch (body.id) {
      case 'entry-selected':
        return Response.json({ id: body.id, snippet: { playlistId, position: 1 } })
      case 'entry-rejected':
        return Response.json(
          { error: { errors: [{ reason: 'manualSortRequired' }] } },
          { status: 400 },
        )
      case 'entry-lost':
        throw new TypeError('Connection lost after the move request reached YouTube.')
      case 'entry-cancelled': {
        const signal = init.signal
        if (!signal) {
          throw new Error('Expected the move request to include an abort signal.')
        }
        await writeFile(recordPath + '.started', '', { flag: 'wx' })
        if (!signal.aborted) {
          await once(signal, 'abort')
        }
        await writeFile(recordPath + '.aborted', '', { flag: 'wx' })
        throw new DOMException('Playlist item move cancelled.', 'AbortError')
      }
      default:
        throw new Error('Unexpected playlist item ID in update.')
    }
  })()
}
