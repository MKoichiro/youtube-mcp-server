import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createLoggingSuite = {
  testFile: 'test/unit/lib/logger/createLogging.test.ts',
  cases: {
    lazyConfiguration: {
      id: 'unit.createLogging.lazyConfiguration',
      title: 'reads injected settings lazily once and delegates record formatting',
      condition:
        'Logging is created, injected settings change before the first log, and two records are emitted.',
      expectedResult:
        'Settings and destination are initialized once at first use; records are delegated to the injected formatter with the supplied fields.',
    },
    customLevelsAndCallsite: {
      id: 'unit.createLogging.customLevelsAndCallsite',
      title: 'supports a different level set and protects the original event and callsite',
      condition:
        'Logging is configured for trace and error; its formatter attempts to replace reserved event and source fields.',
      expectedResult:
        'Only the configured methods and types are exposed, and records retain the original event and actual callsite.',
    },
    levelInference: {
      id: 'unit.createLogging.levelInference',
      title: 'infers logger methods only from the configured levels',
      condition:
        'Only info is listed, while the settings getter declares error as its minimum level.',
      expectedResult:
        'Type checking rejects the unlisted minimum level and limits logger methods to info; settings remain unread.',
    },
    instanceIsolation: {
      id: 'unit.createLogging.instanceIsolation',
      title: 'keeps other logger instances active when one stops',
      condition: 'Two independent loggers emit records before one is stopped.',
      expectedResult:
        'Stopping one logger does not stop or destroy the other logger, which continues recording.',
      patterns: {
        shutdown: {
          label: 'graceful shutdown',
          condition: 'The first logger begins shutdown and waits for its destination to finish.',
        },
        abort: {
          label: 'explicit abort',
          condition: 'The first logger is explicitly aborted.',
        },
        error: {
          label: 'destination error',
          condition: 'The first destination emits an error.',
        },
      },
    },
    configurationFailure: {
      id: 'unit.createLogging.configurationFailure',
      title: 'contains a settings failure within its own logger',
      condition: "One logger's settings getter throws while another logger has healthy settings.",
      expectedResult:
        'The broken logger does not retry or format records; the healthy logger initializes and records normally.',
    },
    // Keep existing case IDs when moving definitions.
    serializationFailure: {
      id: 'unit.logger.serializationFailure',
      title: 'drops only the record whose serialization fails',
      condition:
        'Pino throws synchronously while serializing the first record, then accepts another.',
      expectedResult:
        'The caller sees no exception, both writes are attempted, and the destination is not destroyed.',
    },
    initializationFailure: {
      id: 'unit.logger.initializationFailure',
      title: 'does not retry initialization after destination creation fails',
      condition: 'Destination construction throws before two log calls and shutdown.',
      expectedResult:
        'The caller sees no exception, shutdown completes, and destination construction is attempted only once.',
    },
    retryAndOutputFailure: {
      id: 'unit.logger.retryAndOutputFailure',
      title: 'bounds retries and disables output after an error even if Pino replaced destroy',
      condition:
        'EAGAIN retries reach their limit, drain resets the counter, and an output error occurs after destroy is replaced.',
      expectedResult:
        'Retries are bounded and reset on drain; the original destroy method stops output, further retries fail, and later records are ignored.',
    },
    shutdownFinish: {
      id: 'unit.logger.shutdownFinish',
      title: 'stops accepting records and waits for finish',
      condition: 'Shutdown begins after a record while the destination finish event is delayed.',
      expectedResult:
        'Repeated shutdown returns the same Promise, new records are ignored, and completion waits for finish with one end call.',
    },
    abortDestroyFailure: {
      id: 'unit.logger.abortDestroyFailure',
      title: 'settles a pending shutdown even if destroying the destination throws',
      condition:
        'Abort is called repeatedly during pending shutdown and destination destruction throws.',
      expectedResult:
        'Abort does not throw, destruction is attempted once, and pending shutdown settles.',
    },
    shutdownEndFailure: {
      id: 'unit.logger.shutdownEndFailure',
      title: 'destroys the destination and completes shutdown when end throws synchronously',
      condition: 'The destination end method throws synchronously during shutdown.',
      expectedResult:
        'The destination is destroyed, shutdown resolves, and later records are ignored.',
    },
    shutdownClose: {
      id: 'unit.logger.shutdownClose',
      title: 'resolves pending shutdown on close without receiving finish',
      condition: 'The destination emits close during shutdown without a finish event.',
      expectedResult: 'Pending shutdown resolves and subsequent records are ignored.',
    },
    abortBeforeInitialization: {
      id: 'unit.logger.abortBeforeInitialization',
      title: 'never initializes when aborted before the first log or when logging afterward',
      condition: 'Abort is called twice before the first record, followed by logging and shutdown.',
      expectedResult: 'No destination is ever initialized.',
    },
    shutdownBeforeInitialization: {
      id: 'unit.logger.shutdownBeforeInitialization',
      title: 'never initializes after shutdown',
      condition: 'Shutdown completes before the first record, followed by a log call.',
      expectedResult: 'No destination is ever initialized.',
    },
  },
} as const satisfies CaseSuite
