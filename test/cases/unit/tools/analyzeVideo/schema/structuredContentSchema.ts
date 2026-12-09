import type { CaseSuite } from '#test/cases/types'

/** Check the published shape of an analyze-video result. */
export const analyzeVideoOutputSchemaSuite = {
  testFile: 'test/unit/tools/analyzeVideo/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.analyzeVideoOutputSchema.accepted',
      title: 'accepts a complete result',
      condition: 'Every key is present with a value of the published type.',
      expectedResult: 'Both schemas accept the result. Parsing preserves every value.',
      patterns: {
        defaults: {
          label: 'Gemini defaults',
          condition: 'One evidence scene, and fps and mediaResolution are null.',
        },
        requestedSettings: {
          label: 'requested settings',
          condition: 'fps is 24 and mediaResolution is ultra_high.',
        },
        noEvidence: { label: 'no evidence', condition: 'Gemini cites no scene.' },
        evidenceOutsideRange: {
          label: 'evidence outside the range',
          condition: 'An evidence scene starts after the end of analyzedRange.',
        },
        fractionalSeconds: {
          label: 'fractional seconds',
          condition: 'The evidence, range and video length have fractional parts.',
        },
      },
    },
    missingKey: {
      id: 'unit.analyzeVideoOutputSchema.missingKey',
      title: 'rejects a result without one of its keys',
      condition: 'One key is removed from the result, from the top level or from a nested object.',
      expectedResult: 'The public schema and runtime validation both reject the result.',
      patterns: {
        videoId: { label: 'videoId', condition: 'The video ID is absent.' },
        answer: { label: 'answer', condition: 'The answer is absent.' },
        evidence: { label: 'evidence', condition: 'The evidence array is absent.' },
        analyzedRange: { label: 'analyzedRange', condition: 'The analyzed range is absent.' },
        videoDurationSeconds: {
          label: 'videoDurationSeconds',
          condition: 'The video length is absent.',
        },
        settings: { label: 'settings', condition: 'The settings are absent.' },
        evidenceStart: { label: 'evidence start', condition: 'A scene has no startSeconds.' },
        evidenceEnd: { label: 'evidence end', condition: 'A scene has no endSeconds.' },
        evidenceDescription: {
          label: 'evidence description',
          condition: 'A scene has no description.',
        },
        rangeStart: { label: 'range start', condition: 'analyzedRange has no startSeconds.' },
        rangeEnd: { label: 'range end', condition: 'analyzedRange has no endSeconds.' },
        fps: { label: 'fps', condition: 'settings has no fps, which must be null when omitted.' },
        mediaResolution: {
          label: 'mediaResolution',
          condition: 'settings has no mediaResolution, which must be null when omitted.',
        },
        model: { label: 'model', condition: 'settings has no model.' },
      },
    },
    unknownKey: {
      id: 'unit.analyzeVideoOutputSchema.unknownKey',
      title: 'rejects a result with a key outside the published shape',
      condition: 'An object in the result has an extra key.',
      expectedResult: 'The public schema and runtime validation both reject the result.',
      patterns: {
        result: { label: 'result', condition: 'The result has an extra key.' },
        evidence: { label: 'evidence', condition: 'A scene has an extra key.' },
        analyzedRange: { label: 'analyzedRange', condition: 'The range has an extra key.' },
        settings: { label: 'settings', condition: 'The settings have an extra key.' },
      },
    },
    invalidValue: {
      id: 'unit.analyzeVideoOutputSchema.invalidValue',
      title: 'rejects a value outside the published type or bounds',
      condition: 'One value in the result has the wrong type or is out of range.',
      expectedResult: 'The public schema and runtime validation both reject the result.',
      patterns: {
        nullAnswer: { label: 'null answer', condition: 'The answer is null.' },
        negativeEvidence: {
          label: 'negative evidence time',
          condition: 'A scene starts at -1 seconds.',
        },
        negativeDuration: { label: 'negative video length', condition: 'The length is -1.' },
        zeroFps: { label: 'zero fps', condition: 'settings.fps is 0.' },
        fpsAboveMaximum: { label: 'fps above the maximum', condition: 'settings.fps is 24.1.' },
        unknownResolution: {
          label: 'unknown resolution',
          condition: 'settings.mediaResolution is not one of the four values.',
        },
        nullModel: { label: 'null model', condition: 'settings.model is null.' },
      },
    },
    parsedType: {
      id: 'unit.analyzeVideoOutputSchema.parsedType',
      title: 'exposes the full result shape to the handler',
      condition: 'The handler builds a result of the published type.',
      expectedResult: 'Every key is required, and the two optional settings are a value or null.',
    },
  },
} satisfies CaseSuite
