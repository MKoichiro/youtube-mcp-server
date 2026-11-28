import type { CaseSuite } from '#test/cases/types'

/** Conditions and expectations for verifying and installing a downloaded executable. */
export const downloadVerifiedBinarySuite = {
  testFile: 'test/unit/ytDlp/binary/downloadVerifiedBinary.test.ts',
  cases: {
    publish: {
      id: 'unit.downloadVerifiedBinary.publish',
      title: 'publishes the verified bytes at the final path',
      condition: 'The fetched bytes have the expected SHA256.',
      expectedResult:
        'Returns success with undefined data. Only the verified binary remains, with owner-only execution permissions on POSIX.',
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
      expectedResult:
        'Returns error 3101 with the mismatch checksum status in its cause, removes temporary data and keeps the previous file.',
    },
    missingDownload: {
      id: 'unit.downloadVerifiedBinary.missingDownload',
      title: 'keeps the previous file when the downloaded file is missing at verification',
      condition: 'The checksum check reports that the temporary file is missing.',
      expectedResult:
        'Returns error 3101 with the missing checksum status in its cause, removes temporary data and keeps the previous file.',
    },
    httpError: {
      id: 'unit.downloadVerifiedBinary.httpError',
      title: 'reports the HTTP status and discards the body',
      condition: 'The server returns 503 and cancelling its body rejects.',
      expectedResult:
        'Returns error 3101 with HTTP status 503 in its cause and removes the temporary directory.',
    },
    missingBody: {
      id: 'unit.downloadVerifiedBinary.missingBody',
      title: 'reports a successful HTTP response without a body as a preparation failure',
      condition: 'The HTTP status is 200 and the response body is null.',
      expectedResult: 'Returns error 3101 without a cause and leaves the cache directory empty.',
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
    httpAbort: {
      id: 'unit.downloadVerifiedBinary.httpAbort',
      title: 'preserves cancellation while discarding an HTTP error response',
      condition: 'The request is cancelled while the body of an HTTP 503 response is discarded.',
      expectedResult:
        'Rejects with the original signal reason, removes the temporary directory and keeps only the previous file.',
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
