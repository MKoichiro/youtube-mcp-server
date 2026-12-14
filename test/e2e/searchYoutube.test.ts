import type { RequestListener } from 'node:http'
import { fileURLToPath } from 'node:url'

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { assert, describe, expect, it, onTestFinished } from 'vitest'

import { searchYoutubeOutputSchema } from '#src/tools/searchYoutube/schema/structuredContentSchema'
import { searchYoutubeSuite } from '#test/cases/e2e/searchYoutube'
import { caseRows } from '#test/cases/helpers'
import { startHttpProcess } from '#test/fixtures/httpProcess'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { respondWithYoutubeVideo } from '#test/fixtures/youtubeVideoHttpServer'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const name = 'search-youtube'
const query = 'Kyoto walking tour'
const token = 'next-search-page'
const channelId = 'UCabcdefghijklmnopqrstuv'
const video = {
  id: { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT },
  snippet: { title: 'A walk', channelId },
}
const searchPath = '/youtube/v3/search'
const stdioServer = fileURLToPath(new URL('../fixtures/startStdioServer.ts', import.meta.url))

/**
 * Serve a two-page public search, one deliberately malformed page and selected video metadata.
 *
 * @param request - API-key request from the server process.
 * @param response - Receives the fixed YouTube response for that request.
 * @returns No value.
 */
const respond: RequestListener = (request, response) => {
  const { pathname, searchParams } = new URL(request.url ?? '/', 'http://127.0.0.1')
  if (pathname === '/youtube/v3/videos') {
    respondWithYoutubeVideo(request, response)
    return
  }
  if (
    pathname !== searchPath ||
    request.headers.authorization !== undefined ||
    searchParams.get('key') !== YTF.API_KEY.DUMMY
  ) {
    response.writeHead(400).end()
    return
  }
  if (searchParams.get('q') === 'malformed') {
    response.end(JSON.stringify({ items: [video, { id: { kind: 'youtube#video' } }] }))
    return
  }
  if (searchParams.get('pageToken') === token) {
    response.end(JSON.stringify({ items: [video] }))
    return
  }
  response.end(
    JSON.stringify({
      items: [
        { id: { kind: 'youtube#channel', channelId } },
        { id: { kind: 'youtube#playlist', playlistId: 'PLwalk' } },
      ],
      regionCode: 'JP',
      pageInfo: { totalResults: 3, resultsPerPage: 2 },
      nextPageToken: token,
    }),
  )
}

describe('search-youtube over MCP', () => {
  it.each(
    caseRows(searchYoutubeSuite.cases.pages, {
      stdioLegacy: { transport: 'stdio', protocol: '2025-11-25' },
      stdioModern: { transport: 'stdio', protocol: '2026-07-28' },
      httpLegacy: { transport: 'http', protocol: '2025-11-25' },
      httpModern: { transport: 'http', protocol: '2026-07-28' },
    } as const),
  )(
    '$name',
    async ({ data: { transport, protocol } }) => {
      const youtube = await createYoutubeHttpServer(respond)
      onTestFinished(youtube.close)
      const legacy = protocol === '2025-11-25'
      const client = new Client(
        { name: 'search-client', version: '1.0.0' },
        { versionNegotiation: { mode: legacy ? 'legacy' : { pin: protocol } } },
      )
      const http =
        transport === 'http'
          ? startHttpProcess({ mode: 'youtube', rootUrl: youtube.rootUrl })
          : undefined
      if (http) {
        onTestFinished(() => http.dispose())
      }
      const connection = http
        ? new StreamableHTTPClientTransport(await http.endpoint())
        : new StdioClientTransport({
            command: process.execPath,
            args: ['--enable-source-maps', stdioServer, youtube.rootUrl],
            env: { YOUTUBE_API_KEY: YTF.API_KEY.DUMMY },
            stderr: 'ignore',
          })
      try {
        await client.connect(connection, { timeout: 15_000 })
        expect(client.getNegotiatedProtocolVersion()).toBe(protocol)
        if (connection instanceof StreamableHTTPClientTransport) {
          expect(connection.sessionId !== undefined).toBe(legacy)
        }
        const { tools } = await client.listTools()
        expect(tools.find((tool) => tool.name === name)).toMatchObject({
          annotations: { readOnlyHint: true },
          outputSchema: {
            type: 'object',
            required: ['items', 'regionCode', 'pageInfo', 'nextCursor'],
          },
        })
        const first = await client.callTool({ name, arguments: { q: query, pageSize: 2 } })
        const page = searchYoutubeOutputSchema.parse(first.structuredContent)
        expect(first.isError).toBe(false)
        expect(first.content).toEqual([{ type: 'text', text: JSON.stringify(page) }])
        expect(page).toMatchObject({
          items: [
            { type: 'channel', id: channelId },
            { type: 'playlist', id: 'PLwalk' },
          ],
          regionCode: 'JP',
          pageInfo: { totalResults: 3, resultsPerPage: 2 },
        })
        assert(typeof page.nextCursor === 'string')
        const last = await client.callTool({ name, arguments: { cursor: page.nextCursor } })
        const finalPage = searchYoutubeOutputSchema.parse(last.structuredContent)
        expect(last.isError).toBe(false)
        expect(last.content).toEqual([{ type: 'text', text: JSON.stringify(finalPage) }])
        expect(finalPage).toMatchObject({
          items: [{ type: 'video', id: YTF.VIDEO_ID.DEFAULT, channelId }],
          nextCursor: null,
        })
        expect(
          youtube.requests.map(({ url }) => [
            url.pathname,
            url.searchParams.get('q'),
            url.searchParams.get('maxResults'),
            url.searchParams.get('pageToken'),
          ]),
        ).toEqual([
          [searchPath, query, '2', null],
          [searchPath, query, '2', token],
        ])

        const selected = finalPage.items[0]!
        const details = await client.callTool({
          name: 'get-video-info',
          arguments: { videos: [{ video: selected.id }] },
        })
        const rows = [{ input: selected.id, result: { videoId: selected.id }, error: null }]
        expect(details.isError).toBe(false)
        expect(details.structuredContent).toMatchObject(legacy ? { result: rows } : rows)
        expect(youtube.requests[2]?.url.pathname).toBe('/youtube/v3/videos')

        const invalid = await client.callTool({ name, arguments: { types: 'video' } })
        expect(expectMcpErrorContaining(invalid, 'Input validation error:')).not.toMatch(/\[\d+\]$/)
        expectMcpErrorContaining(
          await client.callTool({
            name,
            arguments: { types: ['playlist'], videoCaption: 'closedCaption' },
          }),
          '[2014]',
        )
        expectMcpErrorContaining(
          await client.callTool({ name, arguments: { cursor: 'broken!' } }),
          '[2015]',
        )
        expect(youtube.requests).toHaveLength(3)
        expectMcpErrorContaining(
          await client.callTool({ name, arguments: { q: 'malformed' } }),
          '[3006]',
        )
        expect(youtube.requests).toHaveLength(4)
      } finally {
        await client.close()
      }
    },
    30_000,
  )
})
