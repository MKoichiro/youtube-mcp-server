import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const httpTransportSuite = {
  testFile: 'test/integration/transport/http.test.ts',
  cases: {
    toolContract: {
      id: 'integration.httpTransport.toolContract',
      title:
        'publishes 25 tools and serves playlist creation and video metadata through the real HTTP SDK',
      condition:
        'A client without a connected channel lists tools over loopback HTTP, attempts to read connected channels with a locked store, requests a playlist creation and looks up video metadata against a local YouTube fixture.',
      expectedResult:
        'Fifteen read-only tools, four non-idempotent writes and six destructive tools expose their schemas without authorization or a YouTube request. Playlist updates advertise both language fields and require a title, description, visibility or original language edit. Public and owner channel details, subscription pages and checks expose their inputs and outputs. Public search and the comment listings advertise their first-page and cursor inputs and page outputs. The move tool lists four outcomes. The playlist items tool advertises the match input, regular page and search result. The connected channel list returns text error 3203 without a YouTube request. Creation reports notExecuted with matching JSON text and sends no request to YouTube. Metadata is returned with matching JSON text, and all 25 tools remain available after an API failure.',
      patterns: {
        legacy: {
          label: 'legacy',
          condition: 'The client uses the legacy handshake without an Origin header.',
        },
        modern: {
          label: 'modern',
          condition: 'The client pins protocol 2026-07-28 and sends an allowed Origin with a port.',
        },
      },
    },
    rejectsHeadersBeforeBody: {
      id: 'integration.httpTransport.rejectsHeadersBeforeBody',
      title: 'rejects forbidden headers before waiting for the request body',
      condition:
        'A POST declares a nonempty body but sends only headers, leaving its request stream unfinished.',
      expectedResult:
        'HTTP 403 arrives before the body is sent, with no MCP instance or YouTube request created.',
      patterns: {
        host: { label: 'forbidden Host', condition: 'The Host hostname is outside the allowlist.' },
        origin: {
          label: 'forbidden Origin',
          condition: 'The Origin hostname is outside the allowlist.',
        },
      },
    },
    rejectsRouteOrMethod: {
      id: 'integration.httpTransport.rejectsRouteOrMethod',
      title: 'rejects invalid routes, missing session IDs and unsupported content types',
      condition: 'A raw HTTP request reaches the loopback transport with allowed headers.',
      expectedResult: 'The expected HTTP status is returned without starting a YouTube request.',
      patterns: {
        trailingSlash: { label: 'trailing slash', condition: 'POST /mcp/ receives HTTP 404.' },
        legacyGet: {
          label: 'legacy GET',
          condition:
            'GET /mcp omits the session ID and receives HTTP 400 with JSON-RPC error -32000 and a null ID.',
        },
        legacyDelete: {
          label: 'legacy DELETE',
          condition:
            'DELETE /mcp omits the session ID and receives HTTP 400 with JSON-RPC error -32000 and a null ID.',
        },
        contentType: {
          label: 'unsupported content type',
          condition: 'POST /mcp with text/plain receives HTTP 415.',
        },
      },
    },
    bodyLimit: {
      id: 'integration.httpTransport.bodyLimit',
      title: 'rejects a body exceeding the four MiB limit before creating an MCP instance',
      condition: 'A POST sends an application/json body larger than 4,194,304 bytes.',
      expectedResult: 'HTTP 413 is returned with no MCP instance or YouTube request created.',
    },
    isolatedDisconnect: {
      id: 'integration.httpTransport.isolatedDisconnect',
      title:
        'cancels one disconnected request while another request and the listener remain usable',
      condition:
        'Two clients have separate tool requests waiting for local YouTube response headers; the first client closes its HTTP transport.',
      expectedResult:
        'Only the first upstream connection closes before fixture cleanup, the second tool succeeds after its response is released, and the second client still lists all 25 tools.',
      patterns: {
        legacy: { label: 'legacy', condition: 'Both clients use the legacy handshake.' },
        modern: { label: 'modern', condition: 'Both clients pin protocol 2026-07-28.' },
      },
    },
    isolatedCancellation: {
      id: 'integration.httpTransport.isolatedCancellation',
      title:
        'routes a cancellation notification to just one of two legacy tool calls with the same request ID',
      condition:
        'Two legacy clients call the video lookup tool with the same JSON-RPC ID and wait for local YouTube responses. The first client cancels its call.',
      expectedResult:
        'The SDK sends a cancellation notification for that ID. The first upstream connection closes while the second stays open and returns a successful tool result.',
    },
    shutdownCancellation: {
      id: 'integration.httpTransport.shutdownCancellation',
      title: 'closes HTTP and lifecycle resources together and cancels a pending upstream request',
      condition:
        'A tool waits for local YouTube response headers when HTTP close and lifecycle close begin together.',
      expectedResult:
        'Repeated HTTP close returns the identical promise, upstream communication closes before fixture cleanup, the client call rejects, and the cancelled tool completes before shutdown resolves.',
      patterns: {
        legacy: { label: 'legacy', condition: 'The client uses the legacy handshake.' },
        modern: { label: 'modern', condition: 'The client pins protocol 2026-07-28.' },
      },
    },
    occupiedPort: {
      id: 'integration.httpTransport.occupiedPort',
      title: 'rejects startup when another listener owns the port',
      condition: 'The requested port is held open by the local YouTube fixture.',
      expectedResult:
        'Startup rejects with EADDRINUSE without a runtime server-error notification, creating an MCP instance, or disturbing the existing listener.',
    },
    abortedBeforeStart: {
      id: 'integration.httpTransport.abortedBeforeStart',
      title: 'does not start listening when shutdown was already requested',
      condition: 'The shutdown signal is aborted before startHttpServer is called.',
      expectedResult:
        'Startup rejects with the identical abort reason without calling Node listen or creating an MCP instance.',
    },
    abortedDuringStart: {
      id: 'integration.httpTransport.abortedDuringStart',
      title: 'cleans up a listener when shutdown interrupts startup',
      condition:
        'The shutdown signal aborts immediately after listen starts, before its listening event.',
      expectedResult:
        'Startup rejects with an AbortError carrying the reason; the Node server closes and never remains listening after the startup promise settles.',
    },
    stoppedDispatch: {
      id: 'integration.httpTransport.stoppedDispatch',
      title: 'rejects dispatch after shutdown is requested',
      condition:
        'The shutdown signal aborts after startup, before the caller closes the HTTP handle.',
      expectedResult:
        'A new request receives HTTP 503 and Connection: close without creating an MCP instance or calling YouTube.',
    },
    forceClose: {
      id: 'integration.httpTransport.forceClose',
      title: 'force-closes an accepted connection with an unfinished body',
      condition:
        'Node has accepted a POST whose declared body has not been sent when forceClose is called.',
      expectedResult:
        'The client connection closes, repeated forceClose is safe, and the HTTP close promise resolves without creating an MCP instance or calling YouTube.',
    },
  },
} as const satisfies CaseSuite
