import type { CaseSuite } from '#test/cases/types'

/** Check Windows DPAPI inputs, outputs and failure handling for Google connection records. */
export const windowsAuthStoreProtectionSuite = {
  testFile: 'test/unit/auth/store/windows/windowsAuthStoreProtection.test.ts',
  cases: {
    protect: {
      id: 'unit.windowsAuthStoreProtection.protect',
      title: 'protects UTF-8 input through the private process pipes',
      condition: 'The fixed PowerShell command succeeds with a binary result.',
      expectedResult:
        'Passes the original UTF-8 bytes on standard input and returns the binary output.',
    },
    unprotect: {
      id: 'unit.windowsAuthStoreProtection.unprotect',
      title: 'restores the record through the Windows reader',
      condition: 'The reader supplies binary ciphertext and the process returns valid UTF-8.',
      expectedResult:
        'Uses the same application purpose and current user scope to restore the exact text.',
    },
    invalidUtf8: {
      id: 'unit.windowsAuthStoreProtection.invalidUtf8',
      title: 'rejects invalid UTF-8 after decryption',
      condition: 'The child exits successfully but returns malformed UTF-8.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without replacement characters.',
    },
    processFailure: {
      id: 'unit.windowsAuthStoreProtection.processFailure',
      title: 'omits process diagnostics from the failure',
      condition: 'A child process or one of its pipes fails.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) with empty params and no cause or private process data in its message.',
      patterns: {
        exit: {
          label: 'nonzero exit',
          condition: 'The child returns bytes but exits with code one.',
        },
        launch: { label: 'launch failure', condition: 'The child emits an error.' },
        input: {
          label: 'input failure',
          condition: 'The child input stream is closed with an error.',
        },
        output: { label: 'output failure', condition: 'The child output stream fails.' },
      },
    },
    unsupported: {
      id: 'unit.windowsAuthStoreProtection.unsupported',
      title: 'requires Windows and a fully qualified system root',
      condition: 'The platform or the system root is unsuitable.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without starting a child process.',
      patterns: {
        otherOs: { label: 'other platform', condition: 'The platform is Linux.' },
        missing: { label: 'missing system root', condition: 'The root is empty.' },
        relative: {
          label: 'drive relative',
          condition: 'The root is relative to the current directory.',
        },
        driveMissing: {
          label: 'no drive',
          condition: 'The root starts with a separator but has no drive or share.',
        },
      },
    },
  },
} as const satisfies CaseSuite
