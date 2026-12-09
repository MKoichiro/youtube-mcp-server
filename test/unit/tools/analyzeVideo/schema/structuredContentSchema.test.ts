import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  analyzeVideoOutputSchema,
  type AnalyzeVideoResult,
} from '#src/tools/analyzeVideo/schema/structuredContentSchema'
import type { MediaResolution } from '#src/videoAnalysis'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { analyzeVideoOutputSchemaSuite } from '#test/cases/unit/tools/analyzeVideo/schema/structuredContentSchema'

const cases = analyzeVideoOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  analyzeVideoOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const scene = { startSeconds: 760, endSeconds: 795, description: 'A slide shows a diagram.' }
const analyzedRange = { startSeconds: 600, endSeconds: 1_500 }
const settings = { fps: null, mediaResolution: null, model: 'gemini-3.5-flash-lite' }
const result = {
  videoId: 'dQw4w9WgXcQ',
  answer: 'The diagram appears at about 12:40.',
  evidence: [scene],
  analyzedRange,
  videoDurationSeconds: 3_600,
  settings,
}

/**
 * Returns a copy of an object without one key.
 *
 * @param value - Object to copy.
 * @param key - Key to leave out of the copy.
 * @returns The copy without the key.
 */
const omit = <T extends object>(value: T, key: keyof T): Partial<T> => {
  const copy: Partial<T> = { ...value }
  delete copy[key]
  return copy
}

describe('analyzeVideoOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      defaults: result,
      requestedSettings: {
        ...result,
        settings: { ...settings, fps: 24, mediaResolution: 'ultra_high' },
      },
      noEvidence: { ...result, evidence: [] },
      evidenceOutsideRange: {
        ...result,
        evidence: [{ ...scene, startSeconds: 1_600, endSeconds: 1_620 }],
      },
      fractionalSeconds: {
        ...result,
        evidence: [{ ...scene, startSeconds: 12.5, endSeconds: 13.75 }],
        analyzedRange: { startSeconds: 12.5, endSeconds: 47.25 },
        videoDurationSeconds: 47.25,
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(analyzeVideoOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.missingKey, {
      videoId: omit(result, 'videoId'),
      answer: omit(result, 'answer'),
      evidence: omit(result, 'evidence'),
      analyzedRange: omit(result, 'analyzedRange'),
      videoDurationSeconds: omit(result, 'videoDurationSeconds'),
      settings: omit(result, 'settings'),
      evidenceStart: { ...result, evidence: [omit(scene, 'startSeconds')] },
      evidenceEnd: { ...result, evidence: [omit(scene, 'endSeconds')] },
      evidenceDescription: { ...result, evidence: [omit(scene, 'description')] },
      rangeStart: { ...result, analyzedRange: omit(analyzedRange, 'startSeconds') },
      rangeEnd: { ...result, analyzedRange: omit(analyzedRange, 'endSeconds') },
      fps: { ...result, settings: omit(settings, 'fps') },
      mediaResolution: { ...result, settings: omit(settings, 'mediaResolution') },
      model: { ...result, settings: omit(settings, 'model') },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(analyzeVideoOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.unknownKey, {
      result: { ...result, analysisId: 'a1' },
      evidence: { ...result, evidence: [{ ...scene, confidence: 0.9 }] },
      analyzedRange: { ...result, analyzedRange: { ...analyzedRange, fps: 1 } },
      settings: { ...result, settings: { ...settings, temperature: 0 } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(analyzeVideoOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidValue, {
      nullAnswer: { ...result, answer: null },
      negativeEvidence: { ...result, evidence: [{ ...scene, startSeconds: -1 }] },
      negativeDuration: { ...result, videoDurationSeconds: -1 },
      zeroFps: { ...result, settings: { ...settings, fps: 0 } },
      fpsAboveMaximum: { ...result, settings: { ...settings, fps: 24.1 } },
      unknownResolution: { ...result, settings: { ...settings, mediaResolution: 'auto' } },
      nullModel: { ...result, settings: { ...settings, model: null } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(analyzeVideoOutputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    expectTypeOf<AnalyzeVideoResult>().toEqualTypeOf<{
      videoId: string
      answer: string
      evidence: { startSeconds: number; endSeconds: number; description: string }[]
      analyzedRange: { startSeconds: number; endSeconds: number }
      videoDurationSeconds: number
      settings: { fps: number | null; mediaResolution: MediaResolution | null; model: string }
    }>()
  })
})
