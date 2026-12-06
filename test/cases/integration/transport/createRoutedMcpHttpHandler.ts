import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createRoutedMcpHttpHandlerSuite = {
  testFile: 'test/integration/transport/createRoutedMcpHttpHandler.test.ts',
  cases: {
    discovery: {
      id: 'integration.createRoutedMcpHttpHandler.discovery',
      title: 'serves the product tool list with the selected session policy',
      condition:
        'An SDK client connects, lists tools and inspects the negotiated protocol and session.',
      expectedResult:
        'All fourteen tool names match and the selected protocol version is reported.',
      patterns: {
        legacy: {
          label: 'legacy',
          condition: 'The client requests the legacy handshake and deletes its session.',
          expectedResult:
            'The client receives a session ID, lists all fourteen tools, and receives 404 on reuse after DELETE.',
        },
        modern: {
          label: 'modern',
          condition: 'The client pins the modern protocol version.',
          expectedResult: 'The client lists all fourteen tools without receiving a session ID.',
        },
      },
    },
    rejection: {
      id: 'integration.createRoutedMcpHttpHandler.rejection',
      title: 'rejects an invalid request before creating a server',
      condition: 'A raw request reaches the router before any session is initialized.',
      expectedResult:
        'The router returns the expected HTTP and JSON-RPC error and does not invoke the factory.',
      patterns: {
        missing: {
          label: 'missing session',
          condition: 'A DELETE omits the legacy session ID and receives HTTP 400.',
        },
        json: {
          label: 'invalid JSON',
          condition:
            'A POST with a JSON media type sends malformed JSON and receives a parse error.',
        },
        media: {
          label: 'invalid media type',
          condition: 'A POST sends malformed JSON under a text media type and receives HTTP 415.',
        },
        modern: {
          label: 'invalid modern request',
          condition:
            'A modern protocol header and a stale session ID accompany a request missing its envelope.',
          expectedResult:
            'The modern SDK returns its invalid-params error with the original numeric request ID.',
        },
        mixed: {
          label: 'mixed batch',
          condition:
            'A batch contains initialization and another request and receives an invalid-request error.',
        },
        params: {
          label: 'invalid initialization parameters',
          condition:
            'An initialize request with ID zero omits its required parameters and receives an invalid-params error with ID zero.',
        },
      },
    },
    bodyBoundary: {
      id: 'integration.createRoutedMcpHttpHandler.bodyBoundary',
      title: 'applies the body limit in bytes while accepting a single initialization in a batch',
      condition:
        'An encoded batch contains a multibyte character and occupies exactly the configured size. The next POST adds one byte.',
      expectedResult:
        'Only the first POST initializes a session. The larger body receives HTTP 413 before another server is created.',
    },
    parsedBody: {
      id: 'integration.createRoutedMcpHttpHandler.parsedBody',
      title: 'uses a previously parsed body and forwards the authentication context',
      condition:
        'The adapter provides a parsed initialization and authentication after the request body has been consumed.',
      expectedResult:
        'The server initializes and its factory receives the original request and authentication information.',
    },
    factoryFailure: {
      id: 'integration.createRoutedMcpHttpHandler.factoryFailure',
      title: 'reports an initialization failure and can serve a subsequent initialization',
      condition: 'The factory rejects the first initialization and succeeds on the second.',
      expectedResult:
        'The router logs the original cause, returns a generic internal error with the request ID, and accepts the next session.',
    },
    cancellation: {
      id: 'integration.createRoutedMcpHttpHandler.cancellation',
      title: 'routes a cancellation notification to the session owning the matching request',
      condition:
        'Two legacy sessions run a pending ping with the same JSON-RPC ID. Only the first session sends a cancellation.',
      expectedResult:
        "The notification receives HTTP 202. Only the first server's request signal is aborted, and the second ping completes.",
    },
  },
} as const satisfies CaseSuite
