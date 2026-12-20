import { youtube } from '@googleapis/youtube'
import { describe, expect, it, onTestFinished } from 'vitest'

import { success } from '#src/result/index'
import { fetchExistingChannelIds } from '#src/youtubeDataApi/channels/fetchExistingChannelIds'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchExistingChannelIdsSuite } from '#test/cases/integration/youtubeDataApi/channels/fetchExistingChannelIds'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = fetchExistingChannelIdsSuite.cases
const signal = new AbortController().signal
const ids = Array.from({ length: 50 }, (_, i) => 'UC' + String(i).padStart(22, '0'))
const first = ids[0]!
const last = ids[49]!

/**
 * Points the public client at one recorded local endpoint.
 *
 * @param body - JSON fixture returned on each request.
 * @returns A promise resolving to the SDK client and recorded requests.
 */
const start = async (body: unknown) => {
  const server = await createYoutubeHttpServer((_req, res) => res.end(JSON.stringify(body)))
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
  return { client, requests: server.requests }
}

describe('fetchExistingChannelIds', () => {
  it(caseTitle(cases.request), async () => {
    const { client, requests } = await start({
      items: [{ id: last }, { id: first }],
      pageInfo: { totalResults: 2 },
    })
    const result = await fetchExistingChannelIds(ids, client, signal)
    expect(result).toStrictEqual(success(new Set([first, last])))
    expect(requests).toHaveLength(1)
    const { url, method } = requests[0]!
    expect(method).toBe('GET')
    expect(url.pathname).toBe('/youtube/v3/channels')
    const query = url.searchParams
    expect(query.getAll('id')).toStrictEqual(ids)
    expect(query.get('key')).toBe(YTF.API_KEY.DUMMY)
    expect(query.getAll('part')).toEqual(['id'])
    expect(query.get('maxResults')).toBe('50')
    expect(query.get('fields')).toBe('items/id,nextPageToken,prevPageToken,pageInfo/totalResults')
    expect(query.has('pageToken')).toBe(false)
  })

  it.each(
    caseRows(cases.invalid, {
      empty: [],
      duplicate: [first, first],
      limit: [...ids, 'UCabcdefghijklmnopqrstuv'],
      malformed: ['@walk'],
    }),
  )('$name', async ({ data }) => {
    const { client, requests } = await start({})
    await expect(fetchExistingChannelIds(data, client, signal)).rejects.toThrow(RangeError)
    expect(requests).toHaveLength(0)
  })
  it.each(
    caseRows(cases.response, {
      empty: { body: { pageInfo: { totalResults: 0 } }, valid: true },
      missing: { body: {}, valid: false },
      extra: { body: { items: [{ id: last }] }, valid: false },
      duplicate: { body: { items: [{ id: first }, { id: first }] }, valid: false },
      total: { body: { items: [], pageInfo: { totalResults: 1 } }, valid: false },
      continuation: { body: { items: [{ id: first }], nextPageToken: 'next' }, valid: false },
    }),
  )('$name', async ({ data }) => {
    const { client, requests } = await start(data.body)
    const res = await fetchExistingChannelIds([first], client, signal)
    if (data.valid) {
      expect(res).toStrictEqual(success(new Set()))
    } else {
      expect(res).toMatchObject({ ok: false, error: { code: 3006 } })
      expect(res).not.toHaveProperty('data')
    }
    expect(requests).toHaveLength(1)
  })
})
