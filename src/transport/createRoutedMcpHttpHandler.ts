import {
  createMcpHandler,
  isInitializeRequest,
  isJsonContentType,
  isJSONRPCRequest,
  isLegacyRequest,
  type McpHttpHandler,
  type McpServerFactory,
  readRequestBody,
  type RequestId,
} from '@modelcontextprotocol/server'

import type { ReportError } from '#src/server/lifecycle'

import { connectLegacyHttpSession } from './connectLegacyHttpSession.ts'
import { createLegacyHttpSessionRegistry } from './createLegacyHttpSessionRegistry.ts'

/**
 * Creates a JSON-RPC error for an HTTP request rejected before session dispatch.
 *
 * @param status - HTTP response status.
 * @param code - JSON-RPC error code.
 * @param message - Public explanation of the rejection.
 * @param id - JSON-RPC request ID when the rejected request is known.
 * @returns The error response.
 */
const rejectRequest = (
  status: number,
  code: number,
  message: string,
  id: RequestId | null = null,
): Response => Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { status })

/**
 * Routes modern exchanges and legacy sessions for one HTTP listener.
 *
 * @param factory - Creates MCP servers with the same tools for both protocol versions.
 * @param maxRequestBodySize - Maximum number of bytes to read from a request body.
 * @param reportError - Reports SDK and session cleanup failures.
 * @returns The HTTP request handler and its shared shutdown operation.
 */
export const createRoutedMcpHttpHandler = (
  factory: McpServerFactory,
  maxRequestBodySize: number,
  reportError: ReportError,
): Pick<McpHttpHandler, 'fetch' | 'close'> => {
  const modern = createMcpHandler(factory, {
    legacy: 'reject',
    responseMode: 'auto',
    maxRequestBodySize,
    onerror: reportError,
  })
  const sessions = createLegacyHttpSessionRegistry(reportError)
  let closing: Promise<void> | undefined

  return {
    /**
     * @param request - HTTP request from the listener.
     * @param options - Authentication information and any pre-parsed body from the SDK adapter.
     * @returns The response for the selected protocol version.
     */
    async fetch(request, options = {}) {
      const { method, headers } = request
      const unsupportedMedia = method === 'POST' && !isJsonContentType(headers.get('content-type'))
      if (method === 'POST' && !unsupportedMedia && options.parsedBody === undefined) {
        try {
          const body = await readRequestBody(request, maxRequestBodySize)
          if (body.tooLarge) {
            return rejectRequest(
              413,
              -32000,
              `Payload Too Large: Request body must not exceed ${maxRequestBodySize} bytes`,
            )
          }
          options = { ...options, parsedBody: JSON.parse(body.text) as unknown }
        } catch {
          return rejectRequest(400, -32700, 'Parse error: Invalid JSON')
        }
      }

      const legacy =
        !unsupportedMedia &&
        (await isLegacyRequest(request, options.parsedBody, { maxRequestBodySize }))
      if (closing !== undefined) {
        return rejectRequest(503, -32000, 'Server is shutting down')
      }
      if (!legacy) {
        return modern.fetch(request, options)
      }
      if (method !== 'POST' && method !== 'GET' && method !== 'DELETE') {
        const response = rejectRequest(405, -32000, 'Method not allowed.')
        response.headers.set('Allow', 'GET, POST, DELETE')
        return response
      }

      const sessionId = headers.get('mcp-session-id')
      if (sessionId !== null) {
        return (
          (await sessions.dispatch(sessionId, request, options)) ??
          rejectRequest(404, -32001, 'Session not found')
        )
      }

      const body = options.parsedBody
      if (Array.isArray(body) && body.length > 1 && body.some(isInitializeRequest)) {
        return rejectRequest(400, -32600, 'Only one initialization request is allowed')
      }
      const message: unknown = Array.isArray(body) ? body[0] : body
      if (method !== 'POST' || !isJSONRPCRequest(message) || message.method !== 'initialize') {
        return rejectRequest(400, -32000, 'Mcp-Session-Id header is required')
      }
      if (!isInitializeRequest(message)) {
        return rejectRequest(400, -32602, 'Invalid initialize parameters', message.id)
      }
      try {
        const response = await sessions.initialize(request, options, (id, publish, retire) =>
          connectLegacyHttpSession(factory, request, {
            sessionId: id,
            initializeId: message.id,
            maxRequestBodySize,
            ...(options.authInfo === undefined ? {} : { authInfo: options.authInfo }),
            publish,
            retire,
          }),
        )
        return response ?? rejectRequest(503, -32000, 'No legacy session is available', message.id)
      } catch (cause) {
        reportError(cause)
        return rejectRequest(500, -32603, 'Internal server error', message.id)
      }
    },

    /** @returns A shared promise that settles after both handlers close. */
    close() {
      closing ??= Promise.all([modern.close().catch(reportError), sessions.close()]).then(
        () => undefined,
      )
      return closing
    },
  }
}
