import type { CaseSuite } from '#test/cases/types'

/** Check how the runtime environment determines the distribution artifact. */
export const resolveCurrentYtDlpReleaseSuite = {
  testFile: 'test/unit/ytDlp/binary/resolveCurrentYtDlpRelease.test.ts',
  cases: {
    linuxMaps: {
      id: 'unit.resolveCurrentYtDlpRelease.linuxMaps',
      title: 'resolves the release using mapped loader files',
      condition: 'The process runs on Linux.',
      expectedResult: 'Only a single identified C library determines the release.',
      patterns: {
        glibc: {
          label: 'glibc loader',
          condition: 'The x64 process maps include the glibc x64 loader.',
          expectedResult: 'Returns the glibc x64 release.',
        },
        musl: {
          label: 'musl loader',
          condition: 'The ARM64 process maps include the musl ARM64 loader.',
          expectedResult: 'Returns the musl ARM64 release.',
        },
        versioned: {
          label: 'versioned glibc loader',
          condition: 'A versioned glibc loader is mapped under its real name.',
          expectedResult: 'Returns the glibc x64 release.',
        },
        muslLib: {
          label: 'musl shared library',
          condition: 'The x64 loader is mapped under the musl shared library name.',
          expectedResult: 'Returns the musl x64 release.',
        },
        ambiguous: {
          label: 'both libraries',
          condition: 'The process maps include both glibc and musl loaders.',
          expectedResult: 'Returns undefined.',
        },
        unknown: {
          label: 'unrecognized files',
          condition: 'A directory has a loader name and a backup file has a loader prefix.',
          expectedResult: 'Returns undefined.',
        },
      },
    },
    otherPlatform: {
      id: 'unit.resolveCurrentYtDlpRelease.otherPlatform',
      title: 'selects the release without reading Linux process maps',
      condition: 'The process runs outside Linux.',
      expectedResult: 'Selects the platform asset when available.',
      patterns: {
        windows: {
          label: 'Windows x64',
          condition: 'The target is Windows x64.',
          expectedResult: 'Returns the Windows x64 release.',
        },
        mac: {
          label: 'macOS ARM64',
          condition: 'The target is macOS ARM64.',
          expectedResult: 'Returns the universal macOS release.',
        },
        unsupported: {
          label: 'an unsupported OS',
          condition: 'The target is an unsupported OS.',
          expectedResult: 'Returns undefined.',
        },
      },
    },
    readError: {
      id: 'unit.resolveCurrentYtDlpRelease.readError',
      title: 'propagates an ordinary read failure',
      condition: 'Reading the Linux process maps fails while the signal is active.',
      expectedResult: 'Rejects with the original I/O error.',
    },
    preAborted: {
      id: 'unit.resolveCurrentYtDlpRelease.preAborted',
      title: 'stops before starting I/O',
      condition: 'The signal is already aborted on entry.',
      expectedResult: 'Rejects with the original reason without reading the process maps.',
    },
    midReadAbort: {
      id: 'unit.resolveCurrentYtDlpRelease.midReadAbort',
      title: 'preserves cancellation while the maps read is pending',
      condition: 'The signal is aborted before the read promise settles.',
      expectedResult: 'Rejects with the original signal reason.',
      patterns: {
        readFailed: {
          label: 'read failure',
          condition: 'The read then rejects with a different error.',
        },
        readSucceeded: {
          label: 'read success',
          condition: 'The read then resolves with valid glibc maps.',
        },
      },
    },
  },
} as const satisfies CaseSuite
