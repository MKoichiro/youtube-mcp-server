import { setImmediate } from 'node:timers/promises'

import { McpServer, WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server'
import { assert, describe, expect, it, vi } from 'vitest'

import { trackLegacyHttpResponse } from '#src/transport/trackLegacyHttpResponse'
import { caseTitle } from '#test/cases/helpers'
import { trackLegacyHttpResponseSuite } from '#test/cases/integration/transport/trackLegacyHttpResponse'

const cases = trackLegacyHttpResponseSuite.cases

describe('legacy HTTP response tracking', () => {
  it(caseTitle(cases.reconnect), async () => {
    const url = 'http://localhost/mcp'
    const version = '2025-11-25'
    const server = new McpServer({ name: 'test', version: '1.0.0' })
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: () => 'test-session',
      enableJsonResponse: true,
      keepAliveMs: 0,
    })
    await server.connect(transport)

    try {
      const initialized = await transport.handleRequest(
        new Request(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
          },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
              protocolVersion: version,
              capabilities: {},
              clientInfo: { name: 'test', version: '1' },
            },
          }),
        }),
      )
      expect(initialized.status).toBe(200)
      await initialized.text()
      const session = initialized.headers.get('mcp-session-id')
      assert.isNotNull(session)
      const headers = {
        accept: 'text/event-stream',
        'mcp-session-id': session,
        'mcp-protocol-version': version,
      }
      const controller = new AbortController()
      const request = new Request(url, { headers, signal: controller.signal })
      const release = vi.fn()
      const first = trackLegacyHttpResponse(
        await transport.handleRequest(request),
        request.signal,
        release,
      )
      expect(first.status).toBe(200)
      assert.isNotNull(first.body)

      const reason = new Error('HTTP connection closed')
      const pending = expect(first.body.getReader().read()).rejects.toBe(reason)
      expect(release).not.toHaveBeenCalled()
      controller.abort(reason)
      await pending
      await setImmediate()
      expect(release).toHaveBeenCalledOnce()

      const next = await transport.handleRequest(new Request(url, { headers }))
      expect(next.status).toBe(200)
      expect(next.headers.get('mcp-session-id')).toBe(session)
      assert.isNotNull(next.body)
      await next.body.cancel()
    } finally {
      await server.close()
    }
  })
})
