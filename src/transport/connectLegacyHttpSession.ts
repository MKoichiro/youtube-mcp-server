import {
  type AuthInfo,
  isJSONRPCErrorResponse,
  isJSONRPCResultResponse,
  type McpHttpHandler,
  McpServer,
  type McpServerFactory,
  type RequestId,
  WebStandardStreamableHTTPServerTransport,
} from '@modelcontextprotocol/server'

/** Inputs for connecting one legacy session after the registry reserves its slot. */
export interface LegacyHttpSessionOptions {
  /** ID reserved by the registry and returned by the SDK to the client. */
  sessionId: string
  /** JSON-RPC ID of the initialize request whose result determines publication. */
  initializeId: RequestId
  /** Maximum number of bytes the SDK may read from an unparsed request. */
  maxRequestBodySize: number
  /** Authentication information supplied by the HTTP adapter, when available. */
  authInfo?: AuthInfo
  /**
   * Makes a successfully initialized session available for subsequent requests.
   * @returns No value.
   */
  publish: () => void
  /**
   * Removes the session from routing and starts cleanup. Must return normally.
   * @returns No value.
   */
  retire: () => void
}

/**
 * Connects a legacy MCP server and publishes its session after a successful initialize response.
 *
 * @param factory - Creates a fresh MCP server for the session.
 * @param request - Original HTTP initialization request.
 * @param options - Reserved session ID, initialization ID, request settings and registry callbacks.
 * @returns The session's HTTP handler and its server shutdown operation.
 * @throws If the server cannot be created or connected, or is already serving another connection.
 */
export const connectLegacyHttpSession = async (
  factory: McpServerFactory,
  request: Request,
  options: LegacyHttpSessionOptions,
): Promise<Pick<McpHttpHandler, 'fetch' | 'close'>> => {
  const { sessionId, initializeId, maxRequestBodySize, authInfo, publish, retire } = options
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => sessionId,
    maxRequestBodySize,
    onsessionclosed: retire,
  })
  transport.onclose = retire

  // An initialize error can also carry HTTP 200 and a session ID.
  const signal = request.signal
  const send = transport.send.bind(transport)
  /**
   * Forwards messages and observes only the final response to the initialization request.
   *
   * @param message - Outgoing JSON-RPC message.
   * @param sendOptions - SDK metadata for routing the message.
   * @returns A promise that settles after the SDK send operation.
   */
  transport.send = async (message, sendOptions) => {
    const success = isJSONRPCResultResponse(message)
    if (!(success || isJSONRPCErrorResponse(message)) || message.id !== initializeId) {
      return send(message, sendOptions)
    }

    transport.send = send
    try {
      await send(message, sendOptions)
    } catch (cause) {
      retire()
      throw cause
    }
    if (success && !signal.aborted) {
      publish()
    }
  }

  const product = await factory({
    era: 'legacy',
    requestInfo: request,
    ...(authInfo === undefined ? {} : { authInfo }),
  })
  const server = product instanceof McpServer ? product.server : product
  if (server.transport !== undefined) {
    throw new Error('The factory returned a server that is already connected.')
  }

  try {
    await product.connect(transport)
  } catch (cause) {
    const [cleanup] = await Promise.allSettled([Promise.resolve().then(() => product.close())])
    if (cleanup.status === 'rejected') {
      throw new AggregateError([cause, cleanup.reason], 'Legacy HTTP session cleanup failed.', {
        cause,
      })
    }
    throw cause
  }

  return {
    fetch: transport.handleRequest.bind(transport),
    close: product.close.bind(product),
  }
}
