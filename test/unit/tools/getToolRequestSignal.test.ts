import type { ServerContext } from '@modelcontextprotocol/server'
import { describe, expect, it, vi } from 'vitest'

import { getToolRequestSignal } from '#src/tools/getToolRequestSignal'
import { caseRows } from '#test/cases/helpers'
import { getToolRequestSignalSuite } from '#test/cases/unit/tools/getToolRequestSignal'

const cases = getToolRequestSignalSuite.cases

/**
 * Builds the SDK context for a single tool request.
 *
 * @param signal - MCP cancellation signal for this call.
 * @returns A context that can also be used as the base for an HTTP request.
 */
const createContext = (signal: AbortSignal): ServerContext => ({
  mcpReq: {
    id: 1,
    method: 'tools/call',
    signal,
    requestState: () => undefined,
    send: vi.fn(),
    notify: vi.fn(),
    log: vi.fn(),
    elicitInput: vi.fn(),
    requestSampling: vi.fn(),
  },
})

describe('getToolRequestSignal', () => {
  it.each(caseRows(cases.noHttpRequest, { stdio: {}, httpWithoutRequest: { http: {} } }))(
    '$name',
    ({ data }) => {
      const controller = new AbortController()
      const signal = getToolRequestSignal({ ...createContext(controller.signal), ...data })

      expect(signal).toBe(controller.signal)
    },
  )

  it.each(
    caseRows(cases.httpCancellation, {
      mcpDuring: { source: 'mcp', alreadyAborted: false },
      httpDuring: { source: 'http', alreadyAborted: false },
      mcpBefore: { source: 'mcp', alreadyAborted: true },
      httpBefore: { source: 'http', alreadyAborted: true },
    } as const),
  )('$name', ({ data }) => {
    const controllers = { mcp: new AbortController(), http: new AbortController() }
    const controller = controllers[data.source]
    const reason = new Error('Request stopped')
    const req = new Request('http://localhost/mcp', { signal: controllers.http.signal })
    if (data.alreadyAborted) {
      controller.abort(reason)
    }

    const signal = getToolRequestSignal({ ...createContext(controllers.mcp.signal), http: { req } })

    expect(signal.aborted).toBe(data.alreadyAborted)
    if (!data.alreadyAborted) {
      controller.abort(reason)
    }
    expect(signal.aborted).toBe(true)
    expect(signal.reason).toBe(reason)
  })
})
