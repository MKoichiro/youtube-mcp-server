import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * One validated page of owned playlists, with the fields requested for each row.
 *
 * @inline
 */
interface OwnedPlaylistPage<Row> {
  readonly items: readonly Row[]
  readonly nextPageToken?: string | null | undefined
}

/**
 * Finds an owned playlist and returns the fields supplied by the page reader.
 *
 * @typeParam Row - Validated playlist row containing at least the playlist ID.
 * @param playlistId - Normalized ID to find in the selected channel's playlists.
 * @param fetchPage - Reads a page using the selected channel and the same cancellation signal.
 * Receives undefined for the first page and the preceding page's token thereafter.
 * @param signal - Cancels the search before a request or while it is in progress.
 * @returns A promise resolving to the matching row, or null at the end of the list.
 * A page failure is returned unchanged. A repeated continuation token yields error 3006.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const findOwnedPlaylist = async <Row extends { readonly id: string }>(
  playlistId: string,
  fetchPage: (pageToken: string | undefined) => Promise<Result<OwnedPlaylistPage<Row>>>,
  signal: AbortSignal,
): Promise<Result<Row | null>> => {
  signal.throwIfAborted()
  const seenTokens = new Set<string>()
  let pageToken: string | undefined

  for (;;) {
    const page = await fetchPage(pageToken)
    signal.throwIfAborted()
    if (!page.ok) {
      return page
    }

    const match = page.data.items.find((item) => item.id === playlistId)
    if (match !== undefined) {
      return success(match)
    }

    const { nextPageToken } = page.data
    if (nextPageToken == null) {
      return success(null)
    }
    if (seenTokens.has(nextPageToken)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    seenTokens.add(nextPageToken)
    pageToken = nextPageToken
  }
}
