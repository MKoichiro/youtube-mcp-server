import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import type { AnalysisRangeInput } from '#src/tools/analyzeVideo/resolveAnalysisRange'
import {
  type AnalyzeVideoInput,
  analyzeVideoInputSchema,
} from '#src/tools/analyzeVideo/schema/inputSchema'
import type { MediaResolution } from '#src/videoAnalysis'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { analyzeVideoInputSchemaSuite } from '#test/cases/unit/tools/analyzeVideo/schema/inputSchema'

const cases = analyzeVideoInputSchemaSuite.cases
const publicSchema = analyzeVideoInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const input = { video: 'dQw4w9WgXcQ', question: 'When does the diagram appear?' }

describe('analyzeVideoInputSchema', () => {
  it(caseTitle(cases.publicShape), () => {
    expect(publicSchema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['video', 'question'],
      properties: {
        video: { type: 'string' },
        question: { type: 'string', pattern: '\\S' },
        startSeconds: { type: 'number', minimum: 0 },
        endSeconds: { type: 'number', exclusiveMinimum: 0 },
        fps: { type: 'number', exclusiveMinimum: 0, maximum: 24 },
        mediaResolution: { type: 'string', enum: ['low', 'medium', 'high', 'ultra_high'] },
      },
    })
    expect(new Set(Object.keys(publicSchema.properties ?? {}))).toEqual(
      new Set(['video', 'question', 'startSeconds', 'endSeconds', 'fps', 'mediaResolution']),
    )
  })

  it.each(
    caseRows(cases.accepted, {
      required: input,
      allOptions: {
        video: 'https://youtu.be/dQw4w9WgXcQ',
        question: input.question,
        startSeconds: 600,
        endSeconds: 1_500,
        fps: 2,
        mediaResolution: 'high',
      },
      emptyVideo: { ...input, video: '' },
      paddedQuestion: { ...input, question: '  What is on the slide?  ' },
      zeroStart: { ...input, startSeconds: 0 },
      fractionalSeconds: { ...input, startSeconds: 12.5, endSeconds: 47.25 },
      endBeforeStart: { ...input, startSeconds: 100, endSeconds: 50 },
      smallFps: { ...input, fps: 0.1 },
      maximumFps: { ...input, fps: 24 },
      lowResolution: { ...input, mediaResolution: 'low' },
      mediumResolution: { ...input, mediaResolution: 'medium' },
      ultraHighResolution: { ...input, mediaResolution: 'ultra_high' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(analyzeVideoInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingVideo: { question: input.question },
      missingQuestion: { video: input.video },
      emptyQuestion: { ...input, question: '' },
      blankQuestion: { ...input, question: ' \t\n　' },
      negativeStart: { ...input, startSeconds: -1 },
      zeroEnd: { ...input, endSeconds: 0 },
      negativeEnd: { ...input, endSeconds: -1 },
      zeroFps: { ...input, fps: 0 },
      fpsAboveMaximum: { ...input, fps: 24.1 },
      unknownResolution: { ...input, mediaResolution: 'MEDIA_RESOLUTION_HIGH' },
      stringSeconds: { ...input, startSeconds: '600' },
      nullOption: { ...input, fps: null },
      unknownKey: { ...input, model: 'gemini-3.5-flash-lite' },
      nullInput: null,
      arrayInput: [],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(analyzeVideoInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.undefinedOption), () => {
    expect(analyzeVideoInputSchema.safeParse({ ...input, fps: undefined }).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    expectTypeOf<AnalyzeVideoInput>().toEqualTypeOf<{
      video: string
      question: string
      startSeconds?: number
      endSeconds?: number
      fps?: number
      mediaResolution?: MediaResolution
    }>()
    expectTypeOf<AnalyzeVideoInput>().toExtend<AnalysisRangeInput>()
  })
})
