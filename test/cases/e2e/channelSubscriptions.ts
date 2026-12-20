import type { CaseSuite } from '#test/cases/types'

const patterns = {
  stdioLegacy: {
    label: 'stdio 2025-11-25',
    condition: 'The stdio client uses legacy negotiation.',
  },
  stdioModern: {
    label: 'stdio 2026-07-28',
    condition: 'The stdio client pins the current version.',
  },
  httpLegacy: { label: 'HTTP 2025-11-25', condition: 'Streamable HTTP uses the legacy session.' },
  httpModern: { label: 'HTTP 2026-07-28', condition: 'Streamable HTTP uses the pinned version.' },
}

/** End-to-end coverage for built channel and subscription tools. */
export const channelSubscriptionsSuite = {
  testFile: 'test/e2e/channelSubscriptions.test.ts',
  cases: {
    channels: {
      id: 'e2e.channelSubscriptions.channels',
      title: 'follows public channel IDs and verifies the selected subscriber across calls',
      condition:
        'The client searches before linking, requests details using an ID, handle and URL, links two channels in turn and reuses a cursor after switching back.',
      expectedResult:
        'All 25 tools are listed. Public details omit owner data. Private tools require linking. Only the work channel subscribes to the target. The page and check agree, times and counts remain distinct, and the stale cursor fails with 2017. JSON matches structured data, requests are read-only and logs exclude sensitive values.',
      patterns,
    },
    failures: {
      id: 'e2e.channelSubscriptions.failures',
      title: 'preserves partial results and stops work after cancellation',
      condition:
        'The client combines a cursor and page size, sends eleven handles, checks a missing handle, encounters a network failure and cancels a handle lookup and the second page of a check.',
      expectedResult:
        'SDK rejection and 2016 have no body. A missing handle returns 3235 with a successful envelope. Network error 3002 preserves verified entries with isError. Both fetches stop, no follow-up lookup runs, the next call works, shutdown completes and logs omit inputs and cancellation reasons.',
      patterns,
    },
  },
} as const satisfies CaseSuite
