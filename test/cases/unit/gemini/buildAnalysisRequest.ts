import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const buildAnalysisRequestSuite = {
  testFile: 'test/unit/gemini/buildAnalysisRequest.test.ts',
  cases: {
    requestBody: {
      id: 'unit.buildAnalysisRequest.requestBody',
      title: 'builds one user_input step with the video, the segment, and the output schema',
      condition:
        'The request covers 600 to 1500 seconds and either omits or supplies fps and media resolution.',
      expectedResult:
        'Returns the model, the canonical watch URL, a static segment from 600s to 1500s, the instructions with the question, the JSON output schema, store false, and automatic_continuation false.',
      patterns: {
        settingsOmitted: {
          label: 'fps and media resolution omitted',
          condition: 'The request has neither an fps key nor a mediaResolution key.',
          expectedResult:
            'The video block has no resolution key and its processing has no fps key.',
        },
        settingsSupplied: {
          label: 'fps and media resolution supplied',
          condition: 'The request has fps 2 and media resolution high.',
          expectedResult: 'The video block has resolution high and its processing has fps 2.',
        },
      },
    },
    offsets: {
      id: 'unit.buildAnalysisRequest.offsets',
      title: 'writes the range as decimal seconds with an s suffix',
      condition: 'The resolved range has the start and end of each pattern.',
      expectedResult:
        'start_offset and end_offset are decimal numbers of seconds followed by s, without exponent notation or trailing zeros.',
      patterns: {
        integers: {
          label: 'whole seconds, including 0',
          condition: 'The range is 0 to 900 seconds.',
          expectedResult: 'The offsets are 0s and 900s.',
        },
        fractions: {
          label: 'fractional seconds',
          condition: 'The range is 600.5 to 1500.25 seconds.',
          expectedResult: 'The offsets are 600.5s and 1500.25s.',
        },
        smallValue: {
          label: 'a value that String writes in exponent form',
          condition: 'The range is 0.0000001 to 0.5 seconds.',
          expectedResult: 'The offsets are 0.0000001s and 0.5s.',
        },
        excessDigits: {
          label: 'more than nine decimal places',
          condition: 'The range starts at 0.1 + 0.2 and ends at 12.123456789012 seconds.',
          expectedResult: 'The offsets are rounded to nine decimal places: 0.3s and 12.123456789s.',
        },
      },
    },
    instructions: {
      id: 'unit.buildAnalysisRequest.instructions',
      title: 'puts the instructions before the unchanged question',
      condition: 'The question contains a line break.',
      expectedResult:
        'The text asks for an answer based only on the video and its audio, for the answer and the evidence descriptions in the language of the question, for evidence scenes, and for M:SS or H:MM:SS times counted from the beginning of the original video, and ends with the question unchanged.',
    },
  },
} as const satisfies CaseSuite
