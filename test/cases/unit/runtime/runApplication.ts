import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const runApplicationSuite = {
  testFile: 'test/unit/runtime/runApplication.test.ts',
  cases: {
    withoutGeminiKey: {
      id: 'unit.runApplication.withoutGeminiKey',
      title: 'starts without creating a video analyzer when no Gemini API key is configured',
      condition:
        'The YouTube API key is set and the Gemini API key is unset. The application starts with a YouTube client factory and a video analyzer factory.',
      expectedResult:
        'The analyzer factory is not called. The runner starts once with the created YouTube client and a null video analysis, and the signal and uncaught failure handlers are registered.',
      patterns: {
        stdio: {
          label: 'stdio',
          condition: 'The transport is stdio.',
        },
        http: {
          label: 'HTTP',
          condition: 'The transport is HTTP.',
        },
      },
    },
    withGeminiKey: {
      id: 'unit.runApplication.withGeminiKey',
      title: 'creates one video analyzer at startup when a Gemini API key is configured',
      condition:
        'The Gemini API key and model are set with surrounding spaces. The application starts with a YouTube client factory and a video analyzer factory.',
      expectedResult:
        'The analyzer factory is called once with the trimmed key. The runner starts once with the created YouTube client, the created analyzer, and the trimmed model.',
      patterns: {
        stdio: {
          label: 'stdio',
          condition: 'The transport is stdio.',
        },
        http: {
          label: 'HTTP',
          condition: 'The transport is HTTP.',
        },
      },
    },
    analyzerCreationFailure: {
      id: 'unit.runApplication.analyzerCreationFailure',
      title: 'stops startup when the video analyzer cannot be created',
      condition:
        'A Gemini API key is set and the video analyzer factory throws an Error whose message is private.',
      expectedResult:
        'server.startup_failed is logged once with an unexpected application error that keeps the original cause, shutdown starts with STARTUP_ERROR, and the runner neither starts nor registers process handlers.',
    },
  },
} as const satisfies CaseSuite
