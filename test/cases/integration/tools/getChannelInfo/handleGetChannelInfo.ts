import type { CaseSuite } from '#test/cases/types'

/** Public lookup reuse, request counts and failure classification through the shared runner. */
export const handleGetChannelInfoSuite = {
  testFile: 'test/integration/tools/getChannelInfo/handleGetChannelInfo.test.ts',
  cases: {
    reuse: {
      id: 'integration.handleGetChannelInfo.reuse',
      title: 'batches only IDs missing after handle lookups',
      condition:
        'The inputs include a handle, a URL, its matching ID and one repeated independent ID.',
      expectedResult:
        'One handle request precedes one lookup of only the remaining ID. The result preserves all positions.',
    },
    notFound: {
      id: 'integration.handleGetChannelInfo.notFound',
      title: 'distinguishes normal no-match from HTTP rejection',
      condition:
        'An independent ID succeeds and one handle produces the public channel-unavailable message.',
      expectedResult: 'Both result positions and the error code are retained in the response body.',
      patterns: {
        normal: {
          label: 'successful no-match',
          condition: 'The API returns a normal empty page.',
          expectedResult: 'Error 3235 is local and the tool succeeds.',
        },
        rejected: {
          label: 'HTTP rejection',
          condition: 'The API returns HTTP 404 with channelNotFound.',
          expectedResult:
            'Error 3235 marks an execution failure and the tool retains the successful ID.',
        },
      },
    },
  },
} as const satisfies CaseSuite
