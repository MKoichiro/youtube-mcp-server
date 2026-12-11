import type { Interactions } from '@google/genai'
import { describe, expect, it } from 'vitest'

import { buildAnalysisRequest } from '#src/gemini/buildAnalysisRequest'
import type { VideoAnalysisRequest } from '#src/videoAnalysis'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { buildAnalysisRequestSuite } from '#test/cases/unit/gemini/buildAnalysisRequest'
import { YTF } from '#test/fixtures/youtube'

const cases = buildAnalysisRequestSuite.cases
const request: VideoAnalysisRequest = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  range: { startSeconds: 600, endSeconds: 1500 },
  question: 'When does the architecture diagram appear?',
  model: 'gemini-3.5-flash-lite',
}
// The schema generated from analysisAnswerSchema: scene times are strings such as 9:40, 10:5, or 1:02:15.
const timeSchema = { type: 'string', pattern: '^\\d+:[0-5]?\\d(:[0-5]?\\d)?$' }
const outputSchema = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    evidence: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          startTime: timeSchema,
          endTime: timeSchema,
          description: { type: 'string' },
        },
        required: ['startTime', 'endTime', 'description'],
      },
    },
  },
  required: ['answer', 'evidence'],
}

/**
 * Builds the parameters and returns the two content blocks of their single user_input step.
 *
 * @param videoAnalysisRequest - Request to build.
 * @returns The video block and the text of the text block.
 * @throws An Error if the input is not one user_input step with a video block and a text block.
 */
const buildContent = (
  videoAnalysisRequest: VideoAnalysisRequest,
): { video: Interactions.VideoContent; text: string } => {
  const { input } = buildAnalysisRequest(videoAnalysisRequest)
  const step = Array.isArray(input) && input.length === 1 ? input[0] : undefined
  if (step?.type !== 'user_input' || step.content === undefined) {
    throw new Error('The input is not one user_input step')
  }
  const [video, text, ...rest] = step.content
  if (video?.type !== 'video' || text?.type !== 'text' || rest.length > 0) {
    throw new Error('The step does not hold exactly a video block and a text block')
  }
  return { video, text: text.text }
}

describe('buildAnalysisRequest', () => {
  it.each(
    caseRows(cases.requestBody, {
      settingsOmitted: { settings: {}, resolution: {}, fps: {} },
      settingsSupplied: {
        settings: { fps: 2, mediaResolution: 'high' } satisfies Partial<VideoAnalysisRequest>,
        resolution: { resolution: 'high' },
        fps: { fps: 2 },
      },
    }),
  )('$name', ({ data: { settings, resolution, fps } }) => {
    // Use a comparison that distinguishes undefined properties from omitted keys.
    expect(buildAnalysisRequest({ ...request, ...settings })).toStrictEqual({
      model: 'gemini-3.5-flash-lite',
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'video',
              uri: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
              ...resolution,
              processing: { type: 'static', start_offset: '600s', end_offset: '1500s', ...fps },
            },
            { type: 'text', text: expect.any(String) as unknown },
          ],
        },
      ],
      response_format: { type: 'text', mime_type: 'application/json', schema: outputSchema },
      store: false,
      automatic_continuation: false,
    })
  })

  it.each(
    caseRows(cases.offsets, {
      integers: { range: { startSeconds: 0, endSeconds: 900 }, offsets: ['0s', '900s'] },
      fractions: {
        range: { startSeconds: 600.5, endSeconds: 1500.25 },
        offsets: ['600.5s', '1500.25s'],
      },
      smallValue: {
        range: { startSeconds: 0.0000001, endSeconds: 0.5 },
        offsets: ['0.0000001s', '0.5s'],
      },
      excessDigits: {
        range: { startSeconds: 0.1 + 0.2, endSeconds: 12.123456789012 },
        offsets: ['0.3s', '12.123456789s'],
      },
    }),
  )('$name', ({ data: { range, offsets } }) => {
    const { processing } = buildContent({ ...request, range }).video
    expect(processing).toStrictEqual({
      type: 'static',
      start_offset: offsets[0],
      end_offset: offsets[1],
    })
  })

  it(caseTitle(cases.instructions), () => {
    const question = 'What is on the slide at 1:30?\nAnswer briefly.'
    const { text } = buildContent({ ...request, question })
    expect(text).toContain('using only the video and its audio')
    expect(text).toContain(
      'Write the answer and every evidence description in the same language as the question.',
    )
    expect(text).toContain('Put the scenes that support the answer in evidence.')
    expect(text).toContain(
      'Give startTime and endTime as positions in the original video, counted from its beginning (0:00), not from the start of the requested segment.',
    )
    expect(text).toContain('Write each time as M:SS, or as H:MM:SS for times of one hour or more')
    expect(text.endsWith(`\n\nQuestion:\n${question}`)).toBe(true)
  })
})
