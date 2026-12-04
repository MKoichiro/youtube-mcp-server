import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'

export const pendingChannelId = 'UC0000000000000000000000'

/**
 * Hold a request for the cancellation test channel until the Google SDK aborts the fetch.
 *
 * @param input - Outgoing Google SDK request.
 * @param options - Google SDK fetch settings, including the abort signal.
 * @param recordPath - Child-local test record path used to notify the parent.
 * @returns A pending fetch for the cancellation channel, or undefined to use the usual fixture.
 */
export const pendingChannelPlaylistPage = (
  input: string | URL | Request,
  options: RequestInit | undefined,
  recordPath: string,
): Promise<Response> | undefined => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (
    url.origin !== 'https://youtube.googleapis.com' ||
    url.pathname !== '/youtube/v3/playlists' ||
    url.searchParams.get('channelId') !== pendingChannelId
  ) {
    return undefined
  }

  const signal = options?.signal ?? (input instanceof Request ? input.signal : undefined)
  if (!signal) {
    throw new Error('Expected an abort signal for the pending playlist request.')
  }

  return (async () => {
    await writeFile(recordPath + '.started', '', { flag: 'wx' })
    if (!signal.aborted) {
      await once(signal, 'abort')
    }
    await writeFile(recordPath + '.aborted', '', { flag: 'wx' })
    throw new DOMException('Playlist request was aborted.', 'AbortError')
  })()
}
