import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { listMatchingPlaylistItems } from '#src/tools/listPlaylistItems/listMatchingPlaylistItems'
import { resolvePlaylistMatchRequest } from '#src/tools/listPlaylistItems/resolvePlaylistMatchRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listMatchingPlaylistItemsSuite } from '#test/cases/integration/tools/listPlaylistItems/listMatchingPlaylistItems'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = listMatchingPlaylistItemsSuite.cases
const playlistId = 'PLstudy'
const first = YTF.VIDEO_ID.DEFAULT
const second = '01234567890'
const signal = new AbortController().signal
const send = vi.fn<typeof fetch>()
const apiKeyClient = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, fetchImplementation: send })
const auth = new OAuth2Client({
  credentials: { access_token: 'test-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  send.mockReset()
  confirmStillActive.mockReset().mockResolvedValue(success(undefined))
  getClient
    .mockReset()
    .mockResolvedValue(success({ channelId: 'UC-active', youtubeClient, confirmStillActive }))
})

/**
 * @param match - Video references to normalize before searching. Defaults to two distinct IDs.
 * @returns The complete filtered listing or a search failure.
 * @throws If the fixture playlist cannot be resolved.
 */
const search = (match: readonly string[] = [first, second]) => {
  const request = resolvePlaylistMatchRequest(playlistId, match)
  assert(request.ok)
  return listMatchingPlaylistItems(request.data, apiKeyClient, getClient, signal)
}

/**
 * @param videoId - Video to which this entry belongs.
 * @param position - Zero-based playlist position returned by YouTube.
 * @param id - Entry ID, derived from the position unless explicitly supplied.
 * @returns A raw item for the specified playlist.
 */
const entry = (videoId: string, position: number, id = 'entry-' + position) => ({
  id,
  snippet: { playlistId, position, resourceId: { kind: 'youtube#video', videoId } },
})

/**
 * @param status - HTTP status the SDK receives.
 * @param reason - Google reason to include in the response body.
 * @returns A fresh error response.
 */
const googleError = (status: number, reason: string) =>
  Response.json({ error: { errors: [{ reason }] } }, { status })

/**
 * @param requests - Credentials, video ID and page token for each expected HTTP request in order.
 * @returns No value.
 * @throws If any request uses a different endpoint, method, filter, page size or credentials.
 */
const expectRequests = (
  requests: readonly (readonly ['api-key' | 'oauth', string, string | null])[],
): void => {
  expect(send).toHaveBeenCalledTimes(requests.length)
  for (const [index, [method, videoId, token]] of requests.entries()) {
    const call = send.mock.calls[index]
    assert(call !== undefined)
    const [input, options] = call
    const url = new URL(input instanceof Request ? input.url : input)
    expect(url.pathname).toBe('/youtube/v3/playlistItems')
    expect(options?.method).toBe('GET')
    expect(url.searchParams.get('maxResults')).toBe('50')
    expect(url.searchParams.get('part')).toBe('snippet')
    expect(url.searchParams.get('playlistId')).toBe(playlistId)
    expect(url.searchParams.get('videoId')).toBe(videoId)
    expect(url.searchParams.get('pageToken')).toBe(token)
    expect(url.searchParams.get('key')).toBe(method === 'api-key' ? YTF.API_KEY.DUMMY : null)
    expect(new Headers(options?.headers).get('authorization')).toBe(
      method === 'oauth' ? 'Bearer test-token' : null,
    )
  }
}

describe('listMatchingPlaylistItems with the YouTube SDK', () => {
  it(caseTitle(cases.publicPages), async () => {
    const positions = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    send
      .mockResolvedValueOnce(
        Response.json({
          items: positions.slice(0, 6).map((p) => entry(first, p)),
          nextPageToken: 'next-a',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ items: positions.slice(6).map((p) => entry(first, p)) }),
      )
      .mockResolvedValueOnce(Response.json({ items: [entry(second, 1)] }))
    const result = await search([first, 'https://youtu.be/' + first, 'abc', second])
    expect(result).toStrictEqual(
      success({
        playlistId,
        items: Array.from({ length: 13 }, (_, index) => ({
          playlistItemId: 'entry-' + index,
          playlistPosition: index + 1,
          videoId: index === 1 ? second : first,
          title: null,
        })),
        nextCursor: null,
        inputErrors: [
          {
            input: 'abc',
            error: {
              code: 2001,
              message: 'Expected a YouTube video URL or an 11-character video ID.',
            },
          },
        ],
      }),
    )
    expectRequests([
      ['api-key', first, null],
      ['api-key', first, 'next-a'],
      ['api-key', second, null],
    ])
    expect(getClient).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.emptyFirst), async () => {
    send
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockResolvedValueOnce(Response.json({ items: [] }))
    expect(await search()).toStrictEqual(
      success({ playlistId, items: [], nextCursor: null, inputErrors: [] }),
    )
    expectRequests([
      ['api-key', first, null],
      ['api-key', second, null],
    ])
    expect(getClient).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.privatePages, {
      denied: [403, 'playlistItemsNotAccessible'],
      missing: [404, 'playlistNotFound'],
    } as const),
  )('$name', async ({ data: [status, reason] }) => {
    send
      .mockResolvedValueOnce(googleError(status, reason))
      .mockResolvedValueOnce(Response.json({ items: [], nextPageToken: 'next-a' }))
      .mockResolvedValueOnce(Response.json({ items: [entry(first, 1)] }))
      .mockResolvedValueOnce(Response.json({ items: [entry(second, 0)] }))
    expect(await search()).toStrictEqual(
      success({
        playlistId,
        items: [
          { playlistItemId: 'entry-0', playlistPosition: 1, videoId: second, title: null },
          { playlistItemId: 'entry-1', playlistPosition: 2, videoId: first, title: null },
        ],
        nextCursor: null,
        inputErrors: [],
      }),
    )
    expectRequests([
      ['api-key', first, null],
      ['oauth', first, null],
      ['oauth', first, 'next-a'],
      ['oauth', second, null],
    ])
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
    expect(confirmStillActive.mock.invocationCallOrder[0]).toBeGreaterThan(
      send.mock.invocationCallOrder[3]!,
    )
  })

  it.each(
    caseRows(cases.keyFailure, {
      quota: { status: 403, reason: 'quotaExceeded', code: 3007 },
      key: { status: 400, reason: 'keyInvalid', code: 3008 },
    }),
  )('$name', async ({ data: { status, reason, code } }) => {
    send.mockResolvedValueOnce(googleError(status, reason))
    const result = await search()
    expect(expectFailureResult(result).code).toBe(code)
    expect(result).not.toHaveProperty('data')
    expectRequests([['api-key', first, null]])
    expect(getClient).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.continuationFailure, {
      denied: { rejection: googleError(403, 'playlistItemsNotAccessible'), code: 3206 },
      token: { rejection: googleError(400, 'invalidPageToken'), code: 3006 },
      network: { rejection: new TypeError('Connection closed'), code: 3002 },
    }),
  )('$name', async ({ data: { rejection, code } }) => {
    send.mockResolvedValueOnce(Response.json({ items: [entry(first, 0)], nextPageToken: 'next-a' }))
    if (rejection instanceof Error) {
      send.mockRejectedValueOnce(rejection)
    } else {
      send.mockResolvedValueOnce(rejection)
    }
    const result = await search()
    expect(expectFailureResult(result).code).toBe(code)
    expect(result).not.toHaveProperty('data')
    expectRequests([
      ['api-key', first, null],
      ['api-key', first, 'next-a'],
    ])
    expect(getClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.laterPrivateFailure), async () => {
    send
      .mockResolvedValueOnce(googleError(404, 'playlistNotFound'))
      .mockResolvedValueOnce(Response.json({ items: [entry(first, 0)] }))
      .mockResolvedValueOnce(googleError(403, 'playlistItemsNotAccessible'))
    const result = await search()
    expect(expectFailureResult(result).code).toBe(3206)
    expect(result).not.toHaveProperty('data')
    expectRequests([
      ['api-key', first, null],
      ['oauth', first, null],
      ['oauth', second, null],
    ])
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.collisions, {
      item: entry(second, 1, 'entry-0'),
      position: entry(second, 0, 'another-entry'),
    }),
  )('$name', async ({ data: duplicate }) => {
    send
      .mockResolvedValueOnce(Response.json({ items: [entry(first, 0)] }))
      .mockResolvedValueOnce(Response.json({ items: [duplicate] }))
    const result = await search()
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
    expectRequests([
      ['api-key', first, null],
      ['api-key', second, null],
    ])
    expect(getClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.channelChanged), async () => {
    send
      .mockResolvedValueOnce(googleError(403, 'playlistItemsNotAccessible'))
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockResolvedValueOnce(Response.json({ items: [entry(second, 0)] }))
    confirmStillActive.mockResolvedValueOnce(failure(EN.AUTH_REGISTRATION_CHANGED))
    const result = await search()
    expect(expectFailureResult(result).code).toBe(3210)
    expect(result).not.toHaveProperty('data')
    expectRequests([
      ['api-key', first, null],
      ['oauth', first, null],
      ['oauth', second, null],
    ])
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
    expect(confirmStillActive.mock.invocationCallOrder[0]).toBeGreaterThan(
      send.mock.invocationCallOrder[2]!,
    )
  })
})
