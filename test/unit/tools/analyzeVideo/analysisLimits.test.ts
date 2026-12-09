import { describe, expect, expectTypeOf, it } from 'vitest'

import { TOKENS_PER_FRAME } from '#src/tools/analyzeVideo/analysisLimits'
import { MEDIA_RESOLUTIONS, type MediaResolution } from '#src/videoAnalysis'
import { caseTitle } from '#test/cases/helpers'
import { analysisLimitsSuite } from '#test/cases/unit/tools/analyzeVideo/analysisLimits'

const cases = analysisLimitsSuite.cases

describe('analysisLimits', () => {
  it(caseTitle(cases.tokensPerFrameKeys), () => {
    expectTypeOf<keyof typeof TOKENS_PER_FRAME>().toEqualTypeOf<MediaResolution | 'unspecified'>()
    expect(new Set(Object.keys(TOKENS_PER_FRAME))).toEqual(
      new Set([...MEDIA_RESOLUTIONS, 'unspecified']),
    )
  })
})
