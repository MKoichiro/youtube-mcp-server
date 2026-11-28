import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const shutdownSuite = {
  testFile: 'test/e2e/shutdown.test.ts',
  cases: {
    normalShutdown: {
      id: 'e2e.shutdown.normalShutdown',
      title: 'flushes diagnostics and exits after a shutdown trigger',
      condition: 'The built server receives a supported shutdown trigger after startup.',
      expectedResult:
        'The process exits without signal termination or stdout output, and complete startup and stopping JSON records remain on stderr.',
      patterns: {
        eof: {
          label: 'EOF',
          condition: 'The client closes standard input.',
          expectedResult:
            'The process exits with code 0, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason CONNECTION_CLOSED.',
        },
        sigint: {
          label: 'SIGINT',
          condition: 'The process receives SIGINT.',
          expectedResult:
            'The process exits with code 130, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason SIGINT.',
        },
        sigterm: {
          label: 'SIGTERM',
          condition: 'The process receives SIGTERM.',
          expectedResult:
            'The process exits with code 143, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason SIGTERM.',
        },
      },
    },
    delayedCloseFailure: {
      id: 'e2e.shutdown.delayedCloseFailure',
      title: 'retains a delayed close error',
      condition: 'MCP server close rejects asynchronously after a shutdown request.',
      expectedResult:
        'The process records startup, stopping, and MCP_RUNTIME_ERROR diagnostics in order, retains source and application stacks, and omits the external error message.',
      patterns: {
        eof: {
          label: 'after EOF',
          condition: 'Standard input closes before the asynchronous close failure.',
          expectedResult:
            'The process exits with code 0 without signal termination; complete startup, stopping, and MCP_RUNTIME_ERROR records appear in order, retaining source and application stacks but excluding the external message.',
        },
        sigterm: {
          label: 'after SIGTERM',
          condition: 'SIGTERM arrives before the asynchronous close failure.',
          expectedResult:
            'The process exits with code 143 without signal termination; complete startup, stopping, and MCP_RUNTIME_ERROR records appear in order, retaining source and application stacks but excluding the external message.',
        },
      },
    },
    sdkRequestCancellation: {
      id: 'e2e.shutdown.sdkRequestCancellation',
      title: 'cancels a real SDK request during server shutdown',
      condition:
        'A request from the real YouTube SDK reaches a local HTTP server that withholds response headers before the shutdown trigger.',
      expectedResult:
        'Exactly one HTTP request is recorded, its connection closes before fixture cleanup, API and tool cancellation records follow server.stopping, and only the initialize response is sent.',
      patterns: {
        eof: {
          label: 'after EOF',
          condition: 'Standard input closes while the HTTP request is pending.',
        },
        sigint: {
          label: 'after SIGINT',
          condition: 'SIGINT arrives while the HTTP request is pending.',
        },
        sigterm: {
          label: 'after SIGTERM',
          condition: 'SIGTERM arrives while the HTTP request is pending.',
        },
      },
    },
    delayedToolCancellation: {
      id: 'e2e.shutdown.delayedToolCancellation',
      title: 'retains cancellation logs until every running tool finishes',
      condition:
        'Two tool calls reach a test-controlled SDK method before shutdown; its promises reject 50 and 100 milliseconds after their abort signals, without HTTP communication.',
      expectedResult:
        'Both API and tool cancellation records remain after server.stopping, no runtime error is logged, and no tool response is sent after connection closure.',
      patterns: {
        eof: {
          label: 'after EOF',
          condition: 'Standard input closes while both requests are pending.',
        },
        sigint: {
          label: 'after SIGINT',
          condition: 'SIGINT arrives while both requests are pending.',
        },
        sigterm: {
          label: 'after SIGTERM',
          condition: 'SIGTERM arrives while both requests are pending.',
        },
      },
    },
    pendingToolDeadline: {
      id: 'e2e.shutdown.pendingToolDeadline',
      title: 'enforces the deadline while a cancelled tool remains pending',
      condition:
        'A tool reaches a test-controlled SDK method, standard input closes, the method ignores cancellation, and an active interval keeps the process alive; no HTTP communication is used.',
      expectedResult:
        'The process exits with code 0 within 900 to 3,000 milliseconds; startup, tool and API starts, and stopping are logged without fabricated completion records.',
    },
    shutdownDeadline: {
      id: 'e2e.shutdown.shutdownDeadline',
      title: 'enforces the deadline when another active handle remains',
      condition: 'An active interval remains after standard input closes.',
      expectedResult:
        'The process exits with code 0 without signal termination within 900 to 3,000 milliseconds after the shutdown request.',
    },
    existingExitCode: {
      id: 'e2e.shutdown.existingExitCode',
      title: 'preserves an existing nonzero exit code',
      condition: 'The process already has exitCode 23 when shutdown begins.',
      expectedResult:
        'The process exits with code 23 without signal termination and preserves that code in the stopping record.',
      patterns: {
        eof: {
          label: 'after EOF',
          condition: 'Standard input closes while exitCode is already 23.',
          expectedResult:
            'The process exits with code 23 without signal termination; the stopping record preserves code 23 and reason CONNECTION_CLOSED.',
        },
        sigterm: {
          label: 'after SIGTERM',
          condition: 'SIGTERM arrives while exitCode is already 23.',
          expectedResult:
            'The process exits with code 23 without signal termination; the stopping record preserves code 23 and reason SIGTERM.',
        },
      },
    },
    firstShutdownReason: {
      id: 'e2e.shutdown.firstShutdownReason',
      title: 'keeps the first shutdown reason when a later signal arrives',
      condition:
        'EOF starts shutdown, close remains pending, and the process then receives SIGINT.',
      expectedResult:
        'SIGINT receipt is acknowledged, but only one stopping record is emitted with the original CONNECTION_CLOSED reason and exit code 0.',
    },
    clientCreationFailure: {
      id: 'e2e.shutdown.clientCreationFailure',
      title: 'records a client creation failure and stops',
      condition: 'Creating the shared YouTube client throws during startup.',
      expectedResult:
        'The process exits with code 1, records UNEXPECTED_ERROR and a stopping record with reason STARTUP_ERROR, and never prints the external error message.',
      patterns: {
        stdio: {
          label: 'stdio',
          condition: 'The stdio transport is selected.',
        },
        http: {
          label: 'HTTP',
          condition: 'The HTTP transport is selected.',
        },
      },
    },
    uncaughtFailure: {
      id: 'e2e.shutdown.uncaughtFailure',
      title: 'records an uncaught failure and stops through the shared shutdown',
      condition: 'A failure that no code handles occurs after startup.',
      expectedResult:
        'The process exits with code 1, records UNEXPECTED_ERROR and a stopping record with reason UNEXPECTED_ERROR, and never prints the external error message.',
      patterns: {
        exception: {
          label: 'uncaught exception',
          condition: 'A signal handler throws an Error.',
        },
        rejection: {
          label: 'unhandled rejection',
          condition: 'A Promise rejects with an Error and has no handler.',
        },
      },
    },
  },
} as const satisfies CaseSuite
