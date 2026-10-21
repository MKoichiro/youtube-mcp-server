import type { CaseSuite } from '../types.ts'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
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
            'The process exits with code 0, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason connection_closed.',
        },
        sigint: {
          label: 'SIGINT',
          condition: 'The process receives SIGINT.',
          expectedResult:
            'The process exits with code 130, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason sigint.',
        },
        sigterm: {
          label: 'SIGTERM',
          condition: 'The process receives SIGTERM.',
          expectedResult:
            'The process exits with code 143, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason sigterm.',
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
            'The process exits with code 23 without signal termination; the stopping record preserves code 23 and reason connection_closed.',
        },
        sigterm: {
          label: 'after SIGTERM',
          condition: 'SIGTERM arrives while exitCode is already 23.',
          expectedResult:
            'The process exits with code 23 without signal termination; the stopping record preserves code 23 and reason sigterm.',
        },
      },
    },
    firstShutdownReason: {
      id: 'e2e.shutdown.firstShutdownReason',
      title: 'keeps the first shutdown reason when a later signal arrives',
      condition:
        'EOF starts shutdown, close remains pending, and the process then receives SIGINT.',
      expectedResult:
        'SIGINT receipt is acknowledged, but only one stopping record is emitted with the original connection_closed reason and exit code 0.',
    },
  },
} as const satisfies CaseSuite
