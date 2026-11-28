import type { CaseSuite } from '#test/cases/types'

/** Conditions and expectations for verifying a cached executable. */
export const checkBinaryChecksumSuite = {
  testFile: 'test/unit/ytDlp/binary/checkBinaryChecksum.test.ts',
  cases: {
    contents: {
      id: 'unit.checkBinaryChecksum.contents',
      title: 'classifies the file by the SHA256 of all its bytes',
      condition: 'Opening and reading the file succeed.',
      expectedResult: 'Closes the file and returns the checksum status.',
      patterns: {
        tail: {
          label: 'last partial buffer',
          condition: 'The file spans 64 KiB plus three distinct bytes.',
          expectedResult: 'Returns verified.',
        },
        changedTail: {
          label: 'changed final byte',
          condition: 'The original checksum is used after altering only the last byte.',
          expectedResult: 'Returns mismatch.',
        },
        empty: {
          label: 'empty file',
          condition: 'The input is empty and its expected checksum matches.',
          expectedResult: 'Returns verified.',
        },
      },
    },
    missing: {
      id: 'unit.checkBinaryChecksum.missing',
      title: 'reports a missing path',
      condition: 'Opening fails because the path does not exist.',
      expectedResult: 'Returns missing.',
    },
    openError: {
      id: 'unit.checkBinaryChecksum.openError',
      title: 'preserves other open errors',
      condition: 'Opening the file fails with a permission error.',
      expectedResult: 'Rejects with that error.',
    },
    nonFile: {
      id: 'unit.checkBinaryChecksum.nonFile',
      title: 'refuses a non-regular file',
      condition: 'The opened handle is not a regular file.',
      expectedResult: 'Closes the handle without reading and rejects.',
    },
    ioError: {
      id: 'unit.checkBinaryChecksum.ioError',
      title: 'preserves errors after opening',
      condition: 'An operation on the open file fails.',
      expectedResult: 'Attempts to close the handle and rejects with the same error.',
      patterns: {
        stat: {
          label: 'checking file type',
          condition: 'The file status operation reports that the file is missing.',
        },
        read: { label: 'reading contents', condition: 'The read operation fails.' },
        close: {
          label: 'closing the handle',
          condition: 'Disposal fails after a successful read.',
        },
      },
    },
    preAborted: {
      id: 'unit.checkBinaryChecksum.preAborted',
      title: 'avoids opening the file after cancellation',
      condition: 'The signal has already been aborted.',
      expectedResult: 'Rejects with the original cancellation reason before opening.',
    },
    midAbort: {
      id: 'unit.checkBinaryChecksum.midAbort',
      title: 'prioritizes cancellation and closes the file',
      condition: 'The signal is aborted during a file operation.',
      expectedResult: 'Closes the file and rejects with the original signal reason.',
      patterns: {
        read: {
          label: 'successful read',
          condition: 'The first read returns part of the file after cancellation.',
        },
        readError: {
          label: 'failed read',
          condition: 'The first read fails with a separate error after cancellation.',
        },
        closeError: {
          label: 'failed cleanup',
          condition: 'Disposal is cancelled and then fails with a separate error.',
        },
      },
    },
  },
} as const satisfies CaseSuite
