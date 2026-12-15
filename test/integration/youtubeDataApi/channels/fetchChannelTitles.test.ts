import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchChannelTitles } from '#src/youtubeDataApi/channels/fetchChannelTitles'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchChannelTitlesSuite } from '#test/cases/integration/youtubeDataApi/channels/fetchChannelTitles'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure, expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchChannelTitlesSuite.cases
const ids = Array.from({ length: 51 }, (_, index) => 'UC' + String(index).padStart(22, '0'))
const first = { id: ids[0], snippet: { title: 'A channel' } }

/**
 * Start a loopback endpoint for a single title lookup.
 *
 * @param handler - Listener supplying the upstream response.
 * @returns A promise resolving to the recording server and an API-key client targeting it.
 */
const startFixture = async (handler: RequestListener) => {
  const server = await createYoutubeHttpServer(handler)
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
  return { server, client }
}

describe('fetchChannelTitles', () => {
  it(caseTitle(cases.request), async () => {
    const batch = ids.slice(0, 50)
    const titles = new Map(batch.map((id, index) => [id, index < 2 ? '同名' : ` Title ${index} `]))
    const items = batch.toReversed().map((id) => ({ id, snippet: { title: titles.get(id) } }))
    let authorization: string | undefined
    const { server, client } = await startFixture((request, response) => {
      authorization = request.headers.authorization
      response.end(JSON.stringify({ items }))
    })

    const result = await fetchChannelTitles(batch, client, new AbortController().signal)

    expect(result).toStrictEqual(success(titles))
    expect(server.requests).toHaveLength(1)
    const { method, url } = server.requests[0]!
    expect(method).toBe('GET')
    expect(url.pathname).toBe('/youtube/v3/channels')
    expect(url.searchParams.getAll('id')).toStrictEqual(batch)
    expect(url.searchParams.size).toBe(54)
    expect(url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
    expect(url.searchParams.get('part')).toBe('snippet')
    expect(url.searchParams.get('maxResults')).toBe('50')
    expect(url.searchParams.get('fields')).toBe('items(id,snippet/title)')
    expect(authorization).toBeUndefined()
  })

  it(caseTitle(cases.missing), async () => {
    const batch = ids.slice(0, 8)
    const items = [
      first,
      { id: ids[1] },
      { id: ids[2], snippet: null },
      { id: ids[3], snippet: {} },
      { id: ids[4], snippet: { title: null } },
      { id: ids[5], snippet: { title: '' } },
      { id: ids[6], snippet: { title: ' \t ' } },
    ]
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify({ items }))
    })

    const result = await fetchChannelTitles(batch, client, new AbortController().signal)

    expect(result).toStrictEqual(
      success(new Map(batch.map((id) => [id, id === first.id ? first.snippet.title : null]))),
    )
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.invalid, {
      missingItems: {},
      unknownId: { items: [first, { id: ids[2] }] },
      duplicate: { items: [{ id: first.id }, first] },
      missingId: { items: [first, { snippet: { title: 'Unknown' } }] },
      invalidId: { items: [first, { id: 1 }] },
      invalidSnippet: { items: [first, { id: ids[1], snippet: 'invalid' }] },
      invalidTitle: { items: [first, { id: ids[1], snippet: { title: 1 } }] },
    }),
  )('$name', async ({ data }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify(data))
    })
    const result = await fetchChannelTitles(ids.slice(0, 2), client, new AbortController().signal)
    expect(expectFailureResult(result)).toMatchObject({
      name: EN.YOUTUBE_RESPONSE_INVALID,
      code: 3006,
    })
    expect(result).not.toHaveProperty('data')
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.http, {
      unauthorized: { status: 401, name: EN.YOUTUBE_AUTH_ERROR, code: 3008 },
      unavailable: { status: 503, name: EN.YOUTUBE_API_ERROR, code: 3010 },
    }),
  )('$name', async ({ data: { status, name, code } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(status)
      response.end(JSON.stringify({ error: { message: 'private upstream message' } }))
    })
    const result = await fetchChannelTitles(ids.slice(0, 1), client, new AbortController().signal)
    const error = expectAuthFailure(result, name, code, { httpStatus: status })
    expect(error.message).not.toContain('private upstream message')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.network), async () => {
    const { server, client } = await startFixture((request) => request.socket.destroy())
    const result = await fetchChannelTitles(ids.slice(0, 1), client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests).toHaveLength(1)
  })

  it.each(caseRows(cases.batchSize, { empty: [], tooMany: ids }))('$name', async ({ data }) => {
    const { server, client } = await startFixture((_request, response) => response.end())
    await expect(fetchChannelTitles(data, client, new AbortController().signal)).rejects.toThrow(
      RangeError,
    )
    expect(server.requests).toHaveLength(0)
  })

  it(caseTitle(cases.aborted), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during lookup')
    const { server, client } = await startFixture((_request, response) => {
      controller.abort(reason)
      response.end(JSON.stringify({ items: [first] }))
    })
    await expect(fetchChannelTitles(ids.slice(0, 1), client, controller.signal)).rejects.toBe(
      reason,
    )
    expect(server.requests).toHaveLength(1)
  })
})
