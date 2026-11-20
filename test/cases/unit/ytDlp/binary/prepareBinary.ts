import type { CaseSuite } from '#test/cases/types'

/** 指定版を準備するときのキャッシュと，複数の要求による共有の検証条件． */
export const prepareBinarySuite = {
  testFile: 'test/unit/ytDlp/binary/prepareBinary.test.ts',
  cases: {
    cache: {
      id: 'unit.prepareBinary.cache',
      title: 'checks the cache before returning an executable path',
      condition: 'A supported POSIX runtime has a cache path.',
      expectedResult: 'Returns the cache path after checking execute permission.',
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
      title: 'rejects when the environment cannot supply a binary path',
      condition: 'Environment resolution cannot finish.',
      expectedResult: 'Rejects before checking the checksum or downloading.',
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
      expectedResult: 'Returns the path without requesting POSIX execute access.',
    },
    share: {
      id: 'unit.prepareBinary.share',
      title: 'joins an active download for the same path',
      condition: 'Two live requests overlap on a missing binary.',
      expectedResult: 'Both return the same path from a single check and download.',
    },
    independent: {
      id: 'unit.prepareBinary.independent',
      title: 'prepares different cache paths independently',
      condition: 'One path is still downloading when another verified path is requested.',
      expectedResult: 'The verified path completes before the first download is released.',
    },
    leave: {
      id: 'unit.prepareBinary.leave',
      title: 'keeps a shared download alive for remaining callers',
      condition: 'One of two callers aborts while the download is pending.',
      expectedResult: 'Only that caller receives its reason and the remaining caller succeeds.',
    },
    restart: {
      id: 'unit.prepareBinary.restart',
      title: 'waits for aborted cleanup before starting fresh work',
      condition: 'Both callers cancel; a new request arrives before cleanup ends.',
      expectedResult:
        'Aborts the shared work and starts one new check after the previous operation settles.',
    },
    failure: {
      id: 'unit.prepareBinary.failure',
      title: 'shares an ordinary failure and permits a later retry',
      condition: 'An overlap receives a download error before either caller cancels.',
      expectedResult: 'Both receive the same error; a later request performs a new download.',
    },
  },
} as const satisfies CaseSuite
