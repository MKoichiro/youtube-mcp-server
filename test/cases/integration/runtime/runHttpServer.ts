import type { CaseSuite } from '#test/cases/types'

/** HTTP runner の起動中停止に対応する固定 ID と説明． */
export const runHttpServerSuite = {
  testFile: 'test/integration/runtime/runHttpServer.test.ts',
  cases: {
    lateStartupAfterStop: {
      id: 'integration.runHttpServer.lateStartupAfterStop',
      title: 'waits for a late startup handle to close before ending logging',
      condition:
        'The registered SIGTERM handler is invoked directly while HTTP startup is held pending; startup then resolves with a handle whose close is held until released.',
      expectedResult:
        'Startup is aborted and exit code 143 is selected; logging remains open until the late handle finishes closing, and startup is never reported as successful.',
    },
    abortedStartupAfterStop: {
      id: 'integration.runHttpServer.abortedStartupAfterStop',
      title: 'treats startup rejection caused by shutdown as an expected stop',
      condition:
        'The registered SIGTERM handler is invoked directly while HTTP startup is held pending; startup then rejects with the same abort reason.',
      expectedResult:
        'Exit code 143 is retained, logging ends after startup settles, and no startup or runtime error is reported.',
    },
  },
} as const satisfies CaseSuite
