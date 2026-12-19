import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, describe, expect, it, onTestFinished } from 'vitest'

import { success } from '#src/result/index'
import { fetchChannelDetails } from '#src/youtubeDataApi/channels/fetchChannelDetails'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchChannelDetailsSuite } from '#test/cases/integration/youtubeDataApi/channels/fetchChannelDetails'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = fetchChannelDetailsSuite.cases
const ids = Array.from({ length: 50 }, (_, i) => 'UC' + String(i).padStart(22, '0'))
const id = ids[0]!
const fields = { includeDescription: true, includeLocalizations: false }
const signal = new AbortController().signal
const parts = [
  'id',
  'snippet',
  'brandingSettings',
  'contentDetails',
  'statistics',
  'status',
  'topicDetails',
]
const commonFields =
  'brandingSettings(channel(keywords,unsubscribedTrailer),image/bannerExternalUrl),'
const counts = 'statistics(subscriberCount,hiddenSubscriberCount,videoCount,viewCount),'
const page = 'pageInfo/totalResults,nextPageToken,prevPageToken'

/**
 * Records requests made by real SDK clients with dummy credentials.
 *
 * @param handler - Test response for the loopback server.
 * @returns The server, observed authorization headers and both clients.
 */
const start = async (handler: RequestListener) => {
  const headers: (string | undefined)[] = []
  const server = await createYoutubeHttpServer((req, res) => {
    headers.push(req.headers.authorization)
    handler(req, res)
  })
  onTestFinished(server.close)
  const auth = new OAuth2Client({
    credentials: { access_token: 'example-token' },
    useAuthRequestParameters: false,
  })
  return {
    server,
    headers,
    publicClient: youtube({ version: 'v3', rootUrl: server.rootUrl, auth: YTF.API_KEY.DUMMY }),
    ownerClient: youtube({
      version: 'v3',
      rootUrl: server.rootUrl,
      auth,
      universeDomain: DEFAULT_UNIVERSE,
    }),
  }
}

describe('fetchChannelDetails', () => {
  it(caseTitle(cases.batch), async () => {
    const { server, headers, publicClient } = await start((_req, res) =>
      res.end(JSON.stringify({ items: ids.toReversed().map((id) => ({ id })) })),
    )
    const result = await fetchChannelDetails(
      { ...fields, kind: 'ids', channelIds: ids },
      publicClient,
      signal,
    )
    assert(result.ok)
    expect(result.data.size).toBe(50)
    for (const key of ids) {
      expect(result.data.get(key)).toStrictEqual(success({ id: key }))
    }
    expect(server.requests).toHaveLength(1)
    expect(headers).toStrictEqual([undefined])
    const { url, method } = server.requests[0]!
    expect(method).toBe('GET')
    expect(url.pathname).toBe('/youtube/v3/channels')
    const query = url.searchParams
    expect(query.getAll('id')).toStrictEqual(ids)
    expect(query.getAll('part')).toStrictEqual(parts)
    expect(query.get('key')).toBe(YTF.API_KEY.DUMMY)
    expect(query.get('maxResults')).toBe('50')
    expect(query.size).toBe(50 + parts.length + 3)
    expect(query.get('fields')).toBe(
      'items(id,snippet(title,description,publishedAt,country,defaultLanguage,thumbnails),' +
        commonFields +
        'contentDetails/relatedPlaylists/uploads,' +
        counts +
        'status(privacyStatus,madeForKids),topicDetails/topicCategories),' +
        page,
    )
  })
  it(caseTitle(cases.handle), async () => {
    const item = {
      id,
      snippet: { title: '散歩' },
      localizations: { en: { title: 'Walk', description: 'omitted' }, fr: { title: 'Promenade' } },
    }
    const { server, headers, publicClient } = await start((_req, res) =>
      res.end(JSON.stringify({ items: [item] })),
    )
    const result = await fetchChannelDetails(
      { kind: 'handle', handle: '@散歩', includeDescription: false, includeLocalizations: true },
      publicClient,
      signal,
    )
    assert(result.ok && result.data)
    expect(result.data.localizations?.en?.description).toBeUndefined()
    expect(result.data.localizations?.fr?.title).toBe('Promenade')
    expect(result.data.snippet?.title).toBe('散歩')
    expect(server.requests).toHaveLength(1)
    expect(headers).toStrictEqual([undefined])
    const query = server.requests[0]!.url.searchParams
    expect(query.get('forHandle')).toBe('@散歩')
    expect(query.get('key')).toBe(YTF.API_KEY.DUMMY)
    expect(query.get('maxResults')).toBe('2')
    expect(query.getAll('part')).toStrictEqual([...parts, 'localizations'])
    expect(query.size).toBe(parts.length + 5)
    expect(query.get('fields')).toBe(
      'items(id,snippet(title,publishedAt,country,defaultLanguage,thumbnails),' +
        commonFields +
        'contentDetails/relatedPlaylists/uploads,' +
        counts +
        'status(privacyStatus,madeForKids),topicDetails/topicCategories,localizations),' +
        page,
    )
  })
  it(caseTitle(cases.mine), async () => {
    const item = {
      id,
      snippet: { title: 'Walks' },
      status: { longUploadsStatus: 'allowed', selfDeclaredMadeForKids: false },
      contentDetails: { relatedPlaylists: { likes: 'LL' } },
    }
    const { server, headers, ownerClient } = await start((_req, res) =>
      res.end(JSON.stringify({ items: [item] })),
    )
    const result = await fetchChannelDetails(
      { ...fields, kind: 'mine', expectedChannelId: id, includeLocalizations: true },
      ownerClient,
      signal,
    )
    expect(result).toStrictEqual(success(item))
    expect(server.requests).toHaveLength(1)
    expect(headers).toStrictEqual(['Bearer example-token'])
    const query = server.requests[0]!.url.searchParams
    expect(query.get('mine')).toBe('true')
    expect(query.get('maxResults')).toBe('2')
    expect(query.getAll('part')).toStrictEqual([...parts, 'localizations'])
    expect(query.size).toBe(parts.length + 4)
    expect(query.get('fields')).toBe(
      'items(id,snippet(title,description,publishedAt,country,defaultLanguage,thumbnails),' +
        commonFields +
        'contentDetails/relatedPlaylists(uploads,likes),' +
        counts +
        'status(privacyStatus,madeForKids,longUploadsStatus,selfDeclaredMadeForKids),topicDetails/topicCategories,localizations),' +
        page,
    )
  })
  it.each(
    caseRows(cases.invalid, {
      empty: [],
      duplicate: [id, id],
      over: [...ids, 'UCabcdefghijklmnopqrstuv'],
    }),
  )('$name', async ({ data }) => {
    const { publicClient, server } = await start((_req, res) => res.end())
    await expect(
      fetchChannelDetails({ ...fields, kind: 'ids', channelIds: data }, publicClient, signal),
    ).rejects.toThrow(RangeError)
    expect(server.requests).toHaveLength(0)
  })
  it.each(caseRows(cases.http, { key: 3235, token: 3003 }))('$name', async ({ data }) => {
    const { publicClient, ownerClient, server } = await start((_req, res) => {
      res.writeHead(404)
      res.end(JSON.stringify({ error: { errors: [{ reason: 'channelNotFound' }] } }))
    })
    const result =
      data === 3235
        ? await fetchChannelDetails(
            { ...fields, kind: 'handle', handle: '@walk' },
            publicClient,
            signal,
          )
        : await fetchChannelDetails(
            { ...fields, kind: 'mine', expectedChannelId: id },
            ownerClient,
            signal,
          )
    expect(result).toMatchObject({ ok: false, error: { code: data } })
    expect(result).not.toHaveProperty('data')
    expect(server.requests).toHaveLength(1)
  })
  it(caseTitle(cases.cancel), async () => {
    const controller = new AbortController()
    const { publicClient, server } = await start((_req, res) => {
      controller.abort(new Error('cancelled'))
      res.end(JSON.stringify({ items: [] }))
    })
    const result = fetchChannelDetails(
      { ...fields, kind: 'handle', handle: '@walk' },
      publicClient,
      controller.signal,
    )
    await expect(result).rejects.toThrow('cancelled')
    expect(server.requests).toHaveLength(1)
  })
})
