import type { CaseSuite } from '#test/cases/types'

/** Check the version cache and sharing of preparation work across concurrent requests. */
export const prepareBinarySuite = {
  testFile: 'test/unit/ytDlp/binary/prepareBinary.test.ts',
  cases: {
    cache: {
      id: 'unit.prepareBinary.cache',
      title: 'checks the cache before returning an executable path',
      condition: 'A supported POSIX runtime has a cache path.',
      expectedResult:
        'Returns the cache path in a successful result after checking execute permission.',
      patterns: {
        verified: {
          label: 'verified cache',
          condition: 'The cached file matches the pinned digest.',
          expectedResult: 'Rechecks the cache on each independent call and never downloads.',
        },
        missing: {
          label: 'missing file',
          condition: 'The checksum check reports no file.',
          expectedResult: 'Downloads exactly once and checks execution permission.',
        },
        mismatch: {
          label: 'mismatched file',
          condition: 'The cached file has a different checksum.',
          expectedResult: 'Downloads exactly once and checks execution permission.',
        },
      },
    },
    environment: {
      id: 'unit.prepareBinary.environment',
      title: 'returns a preparation failure when the release or cache path is unavailable',
      condition: 'The runtime release or its cache path cannot be determined.',
      expectedResult:
        'Returns error 3101 with empty parameters and no cause. Skips checksum, download, and execute permission checks.',
      patterns: {
        release: {
          label: 'unsupported runtime',
          condition: 'No release matches the current runtime.',
        },
        path: {
          label: 'unavailable cache path',
          condition: 'A release is known but its cache path cannot be resolved.',
        },
      },
    },
    preAbort: {
      id: 'unit.prepareBinary.preAbort',
      title: 'preserves a cancelled request before checking the cache',
      condition: 'The caller aborts while runtime release resolution is pending.',
      expectedResult: 'Uses the caller signal for resolution and rejects with its original reason.',
    },
    accessError: {
      id: 'unit.prepareBinary.accessError',
      title: 'reports a POSIX execution permission error',
      condition: 'The checksum matches but the X_OK check rejects.',
      expectedResult: 'Propagates that error without downloading again.',
    },
    windows: {
      id: 'unit.prepareBinary.windows',
      title: 'skips the POSIX executable check on Windows',
      condition: 'The Windows cache entry has a verified checksum.',
      expectedResult:
        'Returns the path in a successful result without requesting POSIX execute access.',
    },
    share: {
      id: 'unit.prepareBinary.share',
      title: 'joins an active download for the same path',
      condition: 'Two live requests overlap on a missing binary.',
      expectedResult:
        'Both receive a successful result with the same path from a single check and download.',
    },
    sharedDownloadFailure: {
      id: 'unit.prepareBinary.sharedDownloadFailure',
      title: 'shares a known download failure and permits a later retry',
      condition: 'Two active callers wait for one download that returns error 3101.',
      expectedResult:
        'Both receive the same failure result. Skips the execute access check and downloads again for the next request.',
    },
    independent: {
      id: 'unit.prepareBinary.independent',
      title: 'prepares different cache paths independently',
      condition: 'One path is still downloading when another verified path is requested.',
      expectedResult:
        'The second request succeeds with its own path before the first download is released.',
    },
    leave: {
      id: 'unit.prepareBinary.leave',
      title: 'keeps a shared download alive for remaining callers',
      condition: 'One of two callers aborts while the download is pending.',
      expectedResult:
        'Only the cancelled caller receives its reason. The remaining caller succeeds with the path.',
    },
    leaveBeforeFailure: {
      id: 'unit.prepareBinary.leaveBeforeFailure',
      title: 'keeps the download failure for the caller still waiting',
      condition: 'One of two callers cancels before the shared download returns error 3101.',
      expectedResult:
        'The cancelled caller gets its original reason. The remaining caller receives the same failure result without an execute access check.',
    },
    restart: {
      id: 'unit.prepareBinary.restart',
      title: 'waits for aborted cleanup before starting fresh work',
      condition: 'Both callers cancel; a new request arrives before cleanup ends.',
      expectedResult:
        'Aborts the shared work and starts one new check after the previous operation settles.',
    },
    restartAfterFailure: {
      id: 'unit.prepareBinary.restartAfterFailure',
      title: 'retries after abandoned work returns a late failure',
      condition:
        'Both callers leave, then a new caller arrives before the abandoned download returns error 3101.',
      expectedResult:
        'Both original requests keep their cancellation reasons. The new request starts a fresh download and checks execute access only after it succeeds.',
    },
    failure: {
      id: 'unit.prepareBinary.failure',
      title: 'shares an ordinary failure and permits a later retry',
      condition: 'An overlap receives a download error before either caller cancels.',
      expectedResult:
        'Both receive the same error. A later request starts a new download and succeeds with the path.',
    },
  },
} as const satisfies CaseSuite
