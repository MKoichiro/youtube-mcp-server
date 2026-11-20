import type { CaseSuite } from '#test/cases/types'

/** 取得した実行ファイルを検証して正式保存する処理の条件と期待結果． */
export const downloadVerifiedBinarySuite = {
  testFile: 'test/unit/ytDlp/binary/downloadVerifiedBinary.test.ts',
  cases: {
    publish: {
      id: 'unit.downloadVerifiedBinary.publish',
      title: 'publishes the verified bytes at the final path',
      condition: 'The fetched bytes have the expected SHA256.',
      expectedResult:
        'Only the verified binary remains, with owner-only execution permissions on POSIX.',
      patterns: {
        missing: {
          label: 'first download',
          condition: 'The destination directory has not been created.',
        },
        replace: { label: 'existing file', condition: 'The destination holds an older file.' },
      },
    },
    mismatch: {
      id: 'unit.downloadVerifiedBinary.mismatch',
      title: 'keeps the previous file on a checksum mismatch',
      condition: 'The response contains bytes with a different checksum.',
      expectedResult: 'Rejects, removes the temporary data and preserves the previous bytes.',
    },
    httpError: {
      id: 'unit.downloadVerifiedBinary.httpError',
      title: 'reports the HTTP status and discards the body',
      condition: 'The server returns 503 and cancelling its body rejects.',
      expectedResult: 'Preserves the HTTP status and removes the temporary directory.',
    },
    missingBody: {
      id: 'unit.downloadVerifiedBinary.missingBody',
      title: 'rejects a successful HTTP response without a body',
      condition: 'The HTTP status is 200 and the response body is null.',
      expectedResult: 'Rejects and leaves the cache directory empty.',
    },
    transferError: {
      id: 'unit.downloadVerifiedBinary.transferError',
      title: 'cleans up after a transfer failure',
      condition: 'A transfer operation rejects.',
      expectedResult: 'Rejects with the error and preserves the previous file.',
      patterns: {
        fetch: {
          label: 'starting the request',
          condition: 'Fetch rejects without returning a response.',
        },
        stream: {
          label: 'reading the response',
          condition: 'The response stream fails after delivering its first chunk.',
        },
      },
    },
    renameError: {
      id: 'unit.downloadVerifiedBinary.renameError',
      title: 'cleans up after a failed publication',
      condition: 'The final path is a directory containing an existing file.',
      expectedResult:
        'Rejects, removes the temporary data and preserves the existing directory and its contents.',
    },
    preAbort: {
      id: 'unit.downloadVerifiedBinary.preAbort',
      title: 'stops before preparing the download',
      condition: 'The supplied signal was aborted before the call.',
      expectedResult: 'Rejects with the original reason and creates no directory or HTTP request.',
    },
    transferAbort: {
      id: 'unit.downloadVerifiedBinary.transferAbort',
      title: 'cancels an unfinished transfer',
      condition: 'The source has delivered one chunk and is waiting for more data.',
      expectedResult:
        'Cancels the response, rejects with the signal reason and keeps only the previous file.',
    },
  },
} as const satisfies CaseSuite
