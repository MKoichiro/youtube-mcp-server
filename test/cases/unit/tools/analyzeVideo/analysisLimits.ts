import type { CaseSuite } from '#test/cases/types'

/** Check that the analysis estimates cover every media resolution setting. */
export const analysisLimitsSuite = {
  testFile: 'test/unit/tools/analyzeVideo/analysisLimits.test.ts',
  cases: {
    tokensPerFrameKeys: {
      id: 'unit.analysisLimits.tokensPerFrameKeys',
      title: 'estimates frame tokens for every media resolution and for none',
      condition:
        'The keys of TOKENS_PER_FRAME are compared with MEDIA_RESOLUTIONS and unspecified.',
      expectedResult:
        'The key type and the runtime keys both equal every MEDIA_RESOLUTIONS value plus unspecified.',
    },
  },
} satisfies CaseSuite
