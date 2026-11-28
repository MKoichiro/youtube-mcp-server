import type { CaseSuite } from '#test/cases/types'

/** Cover the Google consent listener and release of resources during shutdown. */
export const startLoginCallbackListenerSuite = {
  testFile: 'test/integration/auth/login/callback/startLoginCallbackListener.test.ts',
  cases: {
    callback: {
      id: 'integration.startLoginCallbackListener.callback',
      title: 'returns the callback outcome after releasing the port',
      condition: 'A browser visits the actual loopback redirect URI.',
      expectedResult:
        'The browser receives the response and another server can bind the same port after the first result is returned. A failed result contains the classified AppError without a cause.',
      patterns: {
        accepted: {
          label: 'consent granted',
          condition: 'The state and authorization code are valid.',
          expectedResult: 'Sends status 200, returns the code and releases the port.',
        },
        denied: {
          label: 'consent denied',
          condition: 'The provider sends access_denied.',
          expectedResult:
            'Sends status 200, returns AUTH_CONSENT_DENIED (3220) with empty params and releases the port.',
        },
        provider: {
          label: 'provider failure',
          condition: 'The provider sends another error.',
          expectedResult:
            'Sends status 200, returns AUTH_CONSENT_FAILED (3221) with empty params and releases the port.',
        },
        state: {
          label: 'state mismatch',
          condition: 'The returned code has a different state.',
          expectedResult:
            'Sends status 400, returns AUTH_CALLBACK_INVALID (3219) with params.reason set to state-mismatch and releases the port.',
        },
        malformed: {
          label: 'malformed callback',
          condition: 'The matching state has no code or error.',
          expectedResult:
            'Sends status 400, returns AUTH_CALLBACK_INVALID (3219) with params.reason set to invalid-parameters and releases the port.',
        },
      },
    },
    unrelated: {
      id: 'integration.startLoginCallbackListener.unrelated',
      title: 'waits for the callback after an unrelated request',
      condition: 'The browser requests an icon before the callback.',
      expectedResult: 'The first request receives 404 and the later code completes the login.',
    },
    beforeStart: {
      id: 'integration.startLoginCallbackListener.beforeStart',
      title: 'skips listen after an earlier interruption',
      condition: 'The caller passes an already aborted signal.',
      expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) without calling listen.',
    },
    duringStartup: {
      id: 'integration.startLoginCallbackListener.duringStartup',
      title: 'closes a pending bind on interruption',
      condition: 'The caller aborts immediately after starting the listener.',
      expectedResult:
        'Startup returns AUTH_LOGIN_ABORTED (3208) and the server is no longer listening.',
    },
    interrupted: {
      id: 'integration.startLoginCallbackListener.interrupted',
      title: 'stops the active listener on interruption',
      condition: 'The caller aborts before the browser responds.',
      expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) and releases the port.',
    },
    disposed: {
      id: 'integration.startLoginCallbackListener.disposed',
      title: 'allows repeated disposal before receiving a code',
      condition: 'Two disposal calls overlap while waiting for the browser.',
      expectedResult:
        'Both calls complete, the port is released and the result is AUTH_LOGIN_ABORTED (3208).',
    },
    deadline: {
      id: 'integration.startLoginCallbackListener.deadline',
      title: 'expires the login after the ten-minute deadline',
      condition: 'The deadline signal fires while the listener is waiting.',
      expectedResult:
        'Requests a ten-minute timeout, returns AUTH_CALLBACK_TIMEOUT (3222) and releases the port.',
    },
    serverFailure: {
      id: 'integration.startLoginCallbackListener.serverFailure',
      title: 'reports a server error during the login',
      condition: 'The active server emits an error before a callback arrives.',
      expectedResult: 'Returns AUTH_CALLBACK_LISTENER_FAILED (3217) and releases the port.',
    },
    startFailure: {
      id: 'integration.startLoginCallbackListener.startFailure',
      title: 'reports a listen failure during startup',
      condition: 'The listen operation throws before a port is bound.',
      expectedResult: 'Startup returns AUTH_CALLBACK_LISTENER_FAILED (3217).',
    },
    firstResult: {
      id: 'integration.startLoginCallbackListener.firstResult',
      title: 'preserves the first outcome during interruption',
      condition: 'The callback and the interruption occur in the same request event.',
      expectedResult: 'The first outcome is returned after the port is released.',
      patterns: {
        callbackFirst: {
          label: 'callback first',
          condition: 'The callback handler observes the request before interruption.',
          expectedResult: 'Sends status 200, returns the code and releases the port.',
        },
        abortFirst: {
          label: 'interruption first',
          condition: 'The interruption is observed before the callback handler.',
          expectedResult:
            'Sends status 410, returns AUTH_LOGIN_ABORTED (3208) and releases the port.',
        },
      },
    },
    remainingConnection: {
      id: 'integration.startLoginCallbackListener.remainingConnection',
      title: 'closes remaining connections after delivering the reply',
      condition: 'A second local client stays connected during a valid callback.',
      expectedResult:
        'The browser receives the full reply, the second connection closes and the port can be used again.',
    },
  },
} as const satisfies CaseSuite
