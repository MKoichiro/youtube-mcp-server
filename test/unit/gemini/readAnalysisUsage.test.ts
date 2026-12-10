import type { GoogleGenAIInteraction } from '@google/genai'
import { describe, expect, it } from 'vitest'

import { readAnalysisUsage } from '#src/gemini/readAnalysisUsage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { readAnalysisUsageSuite } from '#test/cases/unit/gemini/readAnalysisUsage'

const cases = readAnalysisUsageSuite.cases
const allUndefined = {
  totalInputTokens: undefined,
  inputTokensByModality: undefined,
  totalOutputTokens: undefined,
  totalThoughtTokens: undefined,
  totalCachedTokens: undefined,
  totalToolUseTokens: undefined,
}

/**
 * Reads the token counts from a usage value that may not match the SDK type.
 *
 * @param usage - Usage value as it might arrive in an unvalidated response.
 * @returns The counts read by readAnalysisUsage.
 */
const readUsage = (usage: unknown) =>
  // The SDK does not validate responses, so pass values outside its declared type.
  readAnalysisUsage({ usage } as Pick<GoogleGenAIInteraction, 'usage'>)

describe('readAnalysisUsage', () => {
  it(caseTitle(cases.allCounts), () => {
    expect(
      readUsage({
        total_input_tokens: 27396,
        input_tokens_by_modality: [
          { modality: 'video', tokens: 27301 },
          { modality: 'text', tokens: 95 },
        ],
        total_output_tokens: 120,
        total_thought_tokens: 30,
        total_cached_tokens: 0,
        total_tool_use_tokens: 0,
        total_tokens: 27546,
        cached_tokens_by_modality: [{ modality: 'video', tokens: 0 }],
      }),
    ).toStrictEqual({
      totalInputTokens: 27396,
      inputTokensByModality: [
        { modality: 'video', tokens: 27301 },
        { modality: 'text', tokens: 95 },
      ],
      totalOutputTokens: 120,
      totalThoughtTokens: 30,
      totalCachedTokens: 0,
      totalToolUseTokens: 0,
    })
  })

  it(caseTitle(cases.missingCounts), () => {
    expect(readUsage({})).toStrictEqual(allUndefined)
  })

  it(caseTitle(cases.invalidCounts), () => {
    expect(
      readUsage({
        total_input_tokens: 27396,
        input_tokens_by_modality: [{ modality: 'video', tokens: 27301 }, { modality: 'text' }],
        total_output_tokens: -1,
        total_thought_tokens: 1.5,
        total_cached_tokens: '0',
        total_tool_use_tokens: null,
      }),
    ).toStrictEqual({ ...allUndefined, totalInputTokens: 27396 })
  })

  it.each(caseRows(cases.noUsage, { absent: {}, nonObject: { usage: '27396' } }))(
    '$name',
    ({ data }) => {
      expect(readAnalysisUsage(data as Pick<GoogleGenAIInteraction, 'usage'>)).toBeUndefined()
    },
  )
})
