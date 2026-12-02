import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs stable. */
export const connectLegacyHttpSessionSuite = {
  testFile: 'test/integration/transport/connectLegacyHttpSession.test.ts',
  cases: {
    lifetime: {
      id: 'integration.connectLegacyHttpSession.lifetime',
      title: 'publishes a successful initialization once and retires after a valid DELETE',
      condition:
        'An authenticated caller initializes a session, reuses the request ID for ping, and sends invalid and valid DELETE requests.',
      expectedResult:
        'The factory receives the legacy context, successful responses reach the client, publication occurs once, and only the valid DELETE retires the session.',
    },
    initializeError: {
      id: 'integration.connectLegacyHttpSession.initializeError',
      title: 'delivers an initialization error without publishing the session',
      condition: 'The SDK initialization handler throws after the transport assigns a session ID.',
      expectedResult:
        'The response carries HTTP 200, the reserved ID, and the JSON-RPC error. The connector neither publishes the session nor closes the error response early.',
    },
    disconnect: {
      id: 'integration.connectLegacyHttpSession.disconnect',
      title: 'keeps a session private if the client disconnects during the initialization send',
      condition:
        'The HTTP request is aborted while the SDK is still sending the initialization result.',
      expectedResult:
        'The SDK send completes without publishing the session, including while delivery is pending.',
    },
    sendFailure: {
      id: 'integration.connectLegacyHttpSession.sendFailure',
      title: 'retires on a failed initialization send and propagates the delivery failure',
      condition:
        'The transport receives responses without an open response stream, first for another ID and then for the initialization ID.',
      expectedResult:
        'Both sends reject. Only the initialization failure retires the unpublished session.',
    },
    alreadyConnected: {
      id: 'integration.connectLegacyHttpSession.alreadyConnected',
      title: 'preserves a server already connected to another transport',
      condition: 'The factory returns a server with a live SDK transport.',
      expectedResult:
        'The new connection rejects without closing the server or replacing its original transport.',
    },
    connectFailure: {
      id: 'integration.connectLegacyHttpSession.connectFailure',
      title: 'closes a partially connected server and preserves the connection failure',
      condition: 'The SDK transport fails to start after the server has attached it.',
      expectedResult:
        'The server closes once and releases its transport. The failure is returned to the caller.',
      patterns: {
        cleaned: {
          label: 'cleanup succeeds',
          condition: 'Closing the server resolves normally.',
          expectedResult:
            'The transport is released and the original connection error is rethrown.',
        },
        cleanupFailed: {
          label: 'cleanup fails',
          condition: 'Closing the server reports a second error.',
          expectedResult:
            'An aggregate error preserves both failures in order and identifies the connection failure as its cause.',
        },
      },
    },
  },
} as const satisfies CaseSuite
