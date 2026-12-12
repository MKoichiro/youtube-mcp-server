import type { CaseSuite } from '#test/cases/types'

/** Check which analyze-video arguments reach the handler before any YouTube or Gemini request. */
export const analyzeVideoInputSchemaSuite = {
  testFile: 'test/unit/tools/analyzeVideo/schema/inputSchema.test.ts',
  cases: {
    publicShape: {
      id: 'unit.analyzeVideoInputSchema.publicShape',
      title: 'advertises the required video and question and the bounds of each option',
      condition: 'A client inspects the published JSON Schema.',
      expectedResult:
        'The schema requires the video and a question with a non-whitespace character. It bounds the seconds, fps and media resolution, and forbids extra keys.',
    },
    accepted: {
      id: 'unit.analyzeVideoInputSchema.accepted',
      title: 'passes valid arguments to the handler unchanged',
      condition: 'The arguments match the type and bounds of every key.',
      expectedResult: 'Both schemas accept the arguments. Parsing preserves every value.',
      patterns: {
        required: { label: 'required keys only', condition: 'Only video and question are given.' },
        allOptions: {
          label: 'all options',
          condition: 'A video URL with every optional key and high resolution.',
        },
        emptyVideo: {
          label: 'empty video',
          condition: 'The handler will validate an empty video reference.',
        },
        paddedQuestion: {
          label: 'padded question',
          condition: 'The question begins and ends with whitespace.',
        },
        zeroStart: { label: 'start at zero', condition: 'startSeconds is 0.' },
        fractionalSeconds: {
          label: 'fractional seconds',
          condition: 'startSeconds and endSeconds have fractional parts.',
        },
        endBeforeStart: {
          label: 'end before start',
          condition: 'endSeconds is less than startSeconds, which the handler checks.',
        },
        smallFps: { label: 'small fps', condition: 'fps is a positive fraction.' },
        maximumFps: { label: 'largest fps', condition: 'fps is 24.' },
        lowResolution: { label: 'low resolution', condition: 'mediaResolution is low.' },
        mediumResolution: { label: 'medium resolution', condition: 'mediaResolution is medium.' },
      },
    },
    rejected: {
      id: 'unit.analyzeVideoInputSchema.rejected',
      title: 'rejects arguments outside the type or bounds of a key',
      condition: 'A required key is missing, a key is unknown, or a value is out of range.',
      expectedResult: 'The public schema and runtime validation both reject the arguments.',
      patterns: {
        missingVideo: { label: 'missing video', condition: 'The video key is absent.' },
        missingQuestion: { label: 'missing question', condition: 'The question key is absent.' },
        emptyQuestion: { label: 'empty question', condition: 'The question is an empty string.' },
        blankQuestion: {
          label: 'blank question',
          condition:
            'The question contains only spaces, a tab, a newline and an ideographic space.',
        },
        negativeStart: { label: 'negative start', condition: 'startSeconds is -1.' },
        zeroEnd: { label: 'end at zero', condition: 'endSeconds is 0.' },
        negativeEnd: { label: 'negative end', condition: 'endSeconds is -1.' },
        zeroFps: { label: 'zero fps', condition: 'fps is 0.' },
        fpsAboveMaximum: { label: 'fps above the maximum', condition: 'fps is 24.1.' },
        unknownResolution: {
          label: 'unknown resolution',
          condition: 'mediaResolution is the Gemini API enum name MEDIA_RESOLUTION_HIGH.',
        },
        ultraHighResolution: {
          label: 'ultra high resolution',
          condition: 'mediaResolution is ultra_high, which Gemini does not support for video.',
        },
        stringSeconds: { label: 'string seconds', condition: 'startSeconds is the string 600.' },
        nullOption: { label: 'null option', condition: 'fps is null.' },
        unknownKey: { label: 'unknown key', condition: 'The arguments also specify a model.' },
        nullInput: { label: 'null input', condition: 'The caller supplies null.' },
        arrayInput: { label: 'array input', condition: 'The caller supplies an empty array.' },
      },
    },
    undefinedOption: {
      id: 'unit.analyzeVideoInputSchema.undefinedOption',
      title: 'rejects an option set to undefined',
      condition: 'A JavaScript caller sets fps to undefined instead of omitting it.',
      expectedResult: 'Runtime validation rejects the arguments.',
    },
    parsedType: {
      id: 'unit.analyzeVideoInputSchema.parsedType',
      title: 'exposes the required keys and the options to the handler',
      condition: 'The handler reads the parsed arguments.',
      expectedResult:
        'video and question are strings, and each option may be absent but is never undefined. The arguments fit the range input.',
    },
  },
} satisfies CaseSuite
