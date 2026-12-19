import { youtube } from '@googleapis/youtube'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { handleGetChannelInfo } from '#src/tools/getChannelInfo/handleGetChannelInfo'
import { getChannelInfoOutputSchema } from '#src/tools/getChannelInfo/schema/structuredContentSchema'
import { createToolRunner } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleGetChannelInfoSuite } from '#test/cases/integration/tools/getChannelInfo/handleGetChannelInfo'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = handleGetChannelInfoSuite.cases
const a = 'UCabcdefghijklmnopqrstuv'
const b = 'UC0123456789012345678901'
const signal = new AbortController().signal

describe('public channel detail results', () => {
  it(caseTitle(cases.reuse), async () => {
    const server = await createYoutubeHttpServer((req, res) => {
      const byHandle = new URL(req.url!, server.rootUrl).searchParams.has('forHandle')
      res.end(JSON.stringify({ items: [{ id: byHandle ? a : b }] }))
    })
    onTestFinished(server.close)
    const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
    const channels = [b, '@walk', a, 'youtube.com/@walk/streams', b]
    const result = await handleGetChannelInfo({ channels }, client, signal)
    expect(server.requests).toHaveLength(2)
    expect(server.requests[0]!.url.searchParams.get('forHandle')).toBe('@walk')
    expect(server.requests[1]!.url.searchParams.getAll('id')).toStrictEqual([b])
    expect(result.ok).toBe(true)
    const body = getChannelInfoOutputSchema.parse(result.data)
    expect(body.results.map((row) => row.input)).toStrictEqual(channels)
    expect(body.results.map((row) => row.result?.channelId)).toStrictEqual([b, a, a, a, b])
  })
  it.each(caseRows(cases.notFound, { normal: false, rejected: true }))(
    '$name',
    async ({ data: rejected }) => {
      const server = await createYoutubeHttpServer((req, res) => {
        if (new URL(req.url!, server.rootUrl).searchParams.has('id')) {
          res.end(JSON.stringify({ items: [{ id: b }] }))
        } else if (rejected) {
          res.writeHead(404)
          res.end(JSON.stringify({ error: { errors: [{ reason: 'channelNotFound' }] } }))
        } else {
          res.end(JSON.stringify({ items: [] }))
        }
      })
      onTestFinished(server.close)
      const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
      const { runTool } = createToolRunner()
      const result = await runTool('get-channel-info', signal, (requestSignal) =>
        handleGetChannelInfo({ channels: ['@missing', b] }, client, requestSignal),
      )
      expect(server.requests).toHaveLength(2)
      expect(result.isError).toBe(rejected)
      const body = getChannelInfoOutputSchema.parse(result.structuredContent)
      expect(body.results).toMatchObject([
        { input: '@missing', result: null, error: { code: 3235 } },
        { input: b, result: { channelId: b }, error: null },
      ])
      expect(result.content).toStrictEqual([
        { type: 'text', text: JSON.stringify(result.structuredContent) },
      ])
    },
  )
})
