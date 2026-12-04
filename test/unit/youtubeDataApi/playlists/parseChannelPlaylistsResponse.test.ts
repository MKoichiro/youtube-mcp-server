import { describe, expect, it, vi } from 'vitest'

import { createToolRunner } from '#src/tools/runTool'
import { parseChannelPlaylistsResponse } from '#src/youtubeDataApi/playlists/parseChannelPlaylistsResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseChannelPlaylistsResponseSuite } from '#test/cases/unit/youtubeDataApi/playlists/parseChannelPlaylistsResponse'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseChannelPlaylistsResponseSuite.cases
const token = ' +/次=\n'
const privacyMessage = 'Could not verify the privacy status of a playlist.'
const publicRow = {
  id: 'PL_one',
  snippet: { title: '' },
  contentDetails: { itemCount: 0 },
  status: { privacyStatus: 'public' },
}
const privateRow = { snippet: { title: 'private title' }, status: { privacyStatus: 'private' } }
const unlistedRow = { snippet: { title: 'unlisted title' }, status: { privacyStatus: 'unlisted' } }
const unknownRow = {
  snippet: { title: 'unverified title' },
  status: { privacyStatus: 'upstream value' },
}

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}))

describe('parseChannelPlaylistsResponse', () => {
  it(caseTitle(cases.order), () => {
    const second = { id: 'bad/id', snippet: { title: '演習' }, status: { privacyStatus: 'public' } }
    const firstPlaylist = { playlistId: 'PL_one', title: '', itemCount: 0 }
    const page = parseChannelPlaylistsResponse({
      items: [privateRow, publicRow, second, unlistedRow, publicRow],
      nextPageToken: token,
    })
    expect(page).toStrictEqual({
      ok: true,
      data: {
        playlists: [
          firstPlaylist,
          { playlistId: null, title: '演習', itemCount: null },
          firstPlaylist,
        ],
        nextPageToken: token,
      },
    })
  })

  it.each(
    caseRows(cases.empty, {
      omitted: { input: { items: [] }, expectedToken: null },
      nullToken: { input: { items: [privateRow], nextPageToken: null }, expectedToken: null },
      filtered: {
        input: { items: [privateRow, unlistedRow], nextPageToken: token },
        expectedToken: token,
      },
      noRows: { input: { items: [], nextPageToken: token }, expectedToken: token },
    }),
  )('$name', ({ data: { input, expectedToken } }) => {
    expect(parseChannelPlaylistsResponse(input)).toStrictEqual({
      ok: true,
      data: { playlists: [], nextPageToken: expectedToken },
    })
  })

  it.each(
    caseRows(cases.invalidPage, {
      nullPage: { input: null, path: '$' },
      arrayPage: { input: [], path: '$' },
      missingItems: { input: { nextPageToken: token }, path: '$.items' },
      invalidItems: { input: { items: {} }, path: '$.items' },
      emptyToken: { input: { items: [publicRow], nextPageToken: '' }, path: '$.nextPageToken' },
      numericToken: { input: { items: [privateRow], nextPageToken: 3 }, path: '$.nextPageToken' },
    }),
  )('$name', ({ data: { input, path } }) => {
    const result = parseChannelPlaylistsResponse(input)
    const error = expectFailureResult(result)
    expect(result).not.toHaveProperty('data')
    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.code).toBe(3006)
    expect(error.message).toBe('Invalid YouTube API response.')
    expect(Object.keys(error.params)).toEqual(['details'])
    expect(error.params.details).toMatchObject([{ path }])
    expect(error.params.details).toHaveProperty([0, 'message'], expect.stringMatching(/\S/))
  })

  it.each(
    caseRows(cases.unknownPrivacy, {
      first: { items: [null, publicRow], nextPageToken: token },
      last: { items: [publicRow, unknownRow], nextPageToken: token },
      missingStatus: { items: [privateRow, {}], nextPageToken: null },
      invalidToken: { items: [publicRow, { status: { privacyStatus: null } }], nextPageToken: '' },
    }),
  )('$name', ({ data }) => {
    const result = parseChannelPlaylistsResponse(data)
    const error = expectFailureResult(result)
    expect(result).not.toHaveProperty('data')
    expect(error).not.toHaveProperty('cause')
    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.code).toBe(3006)
    expect(error.message).toBe(privacyMessage)
    expect(error.params).toStrictEqual({ reason: 'unverified-playlist-privacy' })
  })

  it(caseTitle(cases.mcpMessage), async () => {
    const { runTool } = createToolRunner()
    const result = await runTool('list-channel-playlists', new AbortController().signal, () =>
      Promise.resolve(
        parseChannelPlaylistsResponse({ items: [publicRow, unknownRow], nextPageToken: token }),
      ),
    )
    expect(result).toStrictEqual({
      isError: true,
      content: [{ type: 'text', text: `${privacyMessage} [3006]` }],
    })
  })
})
