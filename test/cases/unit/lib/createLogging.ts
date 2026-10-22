import type { CaseSuite } from '../../types.ts'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const createLoggingSuite = {
  testFile: 'test/unit/lib/createLogging.test.ts',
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
  },
} as const satisfies CaseSuite
