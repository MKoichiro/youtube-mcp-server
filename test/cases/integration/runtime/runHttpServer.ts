import type { CaseSuite } from '#test/cases/types'

/** Stable IDs and conditions for shared HTTP runner resources and shutdown during startup. */
export const runHttpServerSuite = {
  testFile: 'test/integration/runtime/runHttpServer.test.ts',
  cases: {
    transcriptAcrossRequests: {
      id: 'integration.runHttpServer.transcriptAcrossRequests',
      title: 'shares the saved transcript across separate HTTP tool calls',
      condition:
        'The real HTTP runner starts on loopback. A modern MCP client requests fixed subtitles larger than one page and sends the returned cursor in a second HTTP request.',
      expectedResult:
        'The second request returns the final page, the joined segments recover the original subtitle text, and the subtitles are fetched only once.',
    },
    playlistsAcrossRequests: {
      id: 'integration.runHttpServer.playlistsAcrossRequests',
      title: 'reuses one access token for both playlist tools across separate HTTP requests',
      condition:
        'The real HTTP runner uses an in-memory channel record and fixed Google responses. A client lists the tools, reads its playlists, and reads the items of the selected playlist.',
      expectedResult:
        'Listing tools reads no credentials and sends no Google request. Both playlist pages are returned, and both YouTube requests carry the same access token after a single refresh.',
    },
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
