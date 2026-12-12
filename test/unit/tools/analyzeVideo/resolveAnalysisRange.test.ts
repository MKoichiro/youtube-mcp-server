import { describe, expect, it } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import {
  type AnalysisRangeInput,
  resolveAnalysisRange,
} from '#src/tools/analyzeVideo/resolveAnalysisRange'
import type { VideoAnalysisRange } from '#src/videoAnalysis'
import { caseRows } from '#test/cases/helpers'
import { resolveAnalysisRangeSuite } from '#test/cases/unit/tools/analyzeVideo/resolveAnalysisRange'

const cases = resolveAnalysisRangeSuite.cases

type RangeRow = {
  readonly input: AnalysisRangeInput
  readonly durationSeconds: number
  readonly expected: VideoAnalysisRange
}

describe('resolveAnalysisRange', () => {
  it.each(
    caseRows(cases.resolvedRange, {
      omitted: {
        input: {},
        durationSeconds: 3_600,
        expected: { startSeconds: 0, endSeconds: 900 },
      },
      omittedShortVideo: {
        input: {},
        durationSeconds: 300,
        expected: { startSeconds: 0, endSeconds: 300 },
      },
      startOnly: {
        input: { startSeconds: 600 },
        durationSeconds: 3_600,
        expected: { startSeconds: 600, endSeconds: 1_500 },
      },
      endBeyondDuration: {
        input: { startSeconds: 3_000, endSeconds: 5_000 },
        durationSeconds: 3_600,
        expected: { startSeconds: 3_000, endSeconds: 3_600 },
      },
      endWithinLimit: {
        input: { startSeconds: 100, endSeconds: 400 },
        durationSeconds: 3_600,
        expected: { startSeconds: 100, endSeconds: 400 },
      },
      limitCutsEnd: {
        input: { startSeconds: 0, endSeconds: 2_000 },
        durationSeconds: 3_600,
        expected: { startSeconds: 0, endSeconds: 900 },
      },
      fractionalSeconds: {
        input: { startSeconds: 12.5, endSeconds: 47.25 },
        durationSeconds: 3_600,
        expected: { startSeconds: 12.5, endSeconds: 47.25 },
      },
    } satisfies Record<string, RangeRow>),
  )('$name', ({ data: { input, durationSeconds, expected } }) => {
    expect(resolveAnalysisRange(input, durationSeconds)).toEqual(success(expected))
  })

  it.each(
    caseRows(cases.tokenLimit, {
      low: { input: { mediaResolution: 'low' }, endSeconds: 900 },
      high: { input: { mediaResolution: 'high' }, endSeconds: 311 },
      threeFps: { input: { fps: 3 }, endSeconds: 376 },
      halfFps: { input: { fps: 0.5 }, endSeconds: 1_379 },
      maximumSettings: { input: { fps: 24, mediaResolution: 'high' }, endSeconds: 14 },
    } satisfies Record<
      string,
      { readonly input: AnalysisRangeInput; readonly endSeconds: number }
    >),
  )('$name', ({ data: { input, endSeconds } }) => {
    expect(resolveAnalysisRange(input, 3_600)).toEqual(success({ startSeconds: 0, endSeconds }))
  })

  it.each(
    caseRows(cases.shortRemainder, {
      remainderUnderMinimum: {
        input: { startSeconds: 2_700 },
        durationSeconds: 3_601,
        expected: { startSeconds: 2_700, endSeconds: 3_601 },
      },
      remainderAtMinimum: {
        input: { startSeconds: 2_700 },
        durationSeconds: 3_602,
        expected: { startSeconds: 2_700, endSeconds: 3_600 },
      },
      requestedEndUnderMinimum: {
        input: { startSeconds: 0, endSeconds: 901.5 },
        durationSeconds: 3_600,
        expected: { startSeconds: 0, endSeconds: 901.5 },
      },
      maximumSettingsNearEnd: {
        input: { startSeconds: 39, fps: 24, mediaResolution: 'high' },
        durationSeconds: 54,
        expected: { startSeconds: 39, endSeconds: 54 },
      },
    } satisfies Record<string, RangeRow>),
  )('$name', ({ data: { input, durationSeconds, expected } }) => {
    expect(resolveAnalysisRange(input, durationSeconds)).toEqual(success(expected))
  })

  it.each(
    caseRows(cases.invalidRange, {
      startAtDuration: { input: { startSeconds: 3_600 }, durationSeconds: 3_600 },
      startBeyondDuration: { input: { startSeconds: 4_000 }, durationSeconds: 3_600 },
      zeroDuration: { input: {}, durationSeconds: 0 },
      endAtStart: { input: { startSeconds: 100, endSeconds: 100 }, durationSeconds: 3_600 },
      endBeforeStart: { input: { startSeconds: 100, endSeconds: 50 }, durationSeconds: 3_600 },
    } satisfies Record<
      string,
      { readonly input: AnalysisRangeInput; readonly durationSeconds: number }
    >),
  )('$name', ({ data: { input, durationSeconds } }) => {
    expect(resolveAnalysisRange(input, durationSeconds)).toMatchObject({
      ok: false,
      error: { name: EN.INPUT_INVALID_ANALYSIS_RANGE, code: 2011, params: { durationSeconds } },
    })
  })
})
