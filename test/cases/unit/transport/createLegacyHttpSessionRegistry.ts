import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createLegacyHttpSessionRegistrySuite = {
  testFile: 'test/unit/transport/createLegacyHttpSessionRegistry.test.ts',
  cases: {
    routing: {
      id: 'unit.createLegacyHttpSessionRegistry.routing',
      title: 'routes requests only after successful initialization',
      condition:
        'The handshake waits before publishing its session ID. The same session is retired twice and receives a late publication.',
      expectedResult:
        'The original request and options reach the connection. The ID works only while published and cleanup runs once.',
    },
    unsuccessfulHandshake: {
      id: 'unit.createLegacyHttpSessionRegistry.unsuccessfulHandshake',
      title: 'delivers an unsuccessful handshake before releasing its slot',
      condition:
        'An HTTP 200 response has a session ID and a JSON-RPC error, and initialization does not publish the ID.',
      expectedResult:
        'The body stays readable and the ID cannot dispatch. The connection closes when the response finishes.',
    },
    connectionFailure: {
      id: 'unit.createLegacyHttpSessionRegistry.connectionFailure',
      title: 'reuses slots after failed connections',
      condition: 'The connection factory rejects 65 consecutive initialization attempts.',
      expectedResult:
        'Every initialization rejects with the original connection error and cleanup reports no additional error.',
    },
    cleanupFailure: {
      id: 'unit.createLegacyHttpSessionRegistry.cleanupFailure',
      title: 'keeps the dispatch error and reports the cleanup error',
      condition:
        'The session fails to dispatch its initialization request and then fails to close.',
      expectedResult:
        'Initialization rejects with the dispatch error and the cleanup error is reported exactly once.',
    },
    capacity: {
      id: 'unit.createLegacyHttpSessionRegistry.capacity',
      title: 'counts initializing and closing sessions against the limit',
      condition:
        '64 connections are opening, then the first published connection starts closing while the others stay open.',
      expectedResult:
        'A new connection is admitted only after a slot finishes closing. Existing published sessions can still dispatch at capacity.',
    },
    idle: {
      id: 'unit.createLegacyHttpSessionRegistry.idle',
      title: 'expires an idle session after its last response finishes',
      condition:
        'A request starts just before expiry and delays its response. Its stream remains open while a second request finishes.',
      expectedResult:
        'The session stays open through dispatch and delivery and expires 30 minutes after the last response ends.',
    },
    stopBeforeConnect: {
      id: 'unit.createLegacyHttpSessionRegistry.stopBeforeConnect',
      title: 'stops a reservation before its connection opens',
      condition: 'Shutdown starts in the same turn as initialization and a new request follows.',
      expectedResult:
        'Both initialization attempts return undefined without connecting, and repeated shutdown calls share a promise.',
    },
    stopDuringConnect: {
      id: 'unit.createLegacyHttpSessionRegistry.stopDuringConnect',
      title: 'waits for a late connection to close during shutdown',
      condition:
        'Shutdown starts while the connection is opening. It tries to publish after shutdown and its cleanup waits.',
      expectedResult:
        'The late session cannot dispatch. Shutdown completes once the pending connection has closed.',
    },
  },
} as const satisfies CaseSuite
