import type { CaseSuite } from '#test/cases/types'

/** Check the runtime, public JSON Schema and parsed TypeScript contracts for transcript tool input. */
export const getVideoTranscriptInputSchemaSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.getVideoTranscriptInputSchema.accepted',
      title: 'preserves the single input string for the transcript handler',
      condition: 'The request contains one video or cursor string.',
      expectedResult: 'Parsing returns the same key and string value.',
      patterns: {
        videoId: { label: 'video ID', condition: 'The video is an 11-character ID.' },
        videoUrl: { label: 'video URL', condition: 'The video URL includes a time parameter.' },
        cursor: { label: 'cursor', condition: 'The cursor is an opaque string.' },
        emptyVideo: { label: 'empty video', condition: 'The video string is empty.' },
        emptyCursor: { label: 'empty cursor', condition: 'The cursor string is empty.' },
      },
    },
    exclusive: {
      id: 'unit.getVideoTranscriptInputSchema.exclusive',
      title: 'requires exactly one of video and cursor',
      condition: 'The object contains both supported keys or neither of them.',
      expectedResult: 'A root validation issue explains how to choose one input.',
      patterns: {
        both: { label: 'both keys', condition: 'Both keys have string values.' },
        neither: { label: 'neither key', condition: 'The object has no properties.' },
      },
    },
    rejected: {
      id: 'unit.getVideoTranscriptInputSchema.rejected',
      title: 'rejects invalid argument shapes',
      condition: 'The request violates the object, string, or allowed-key constraints.',
      expectedResult: 'Input validation fails.',
      patterns: {
        videoNumber: { label: 'numeric video', condition: 'The video value is a number.' },
        cursorNull: { label: 'null cursor', condition: 'The cursor value is null.' },
        videoUndefined: { label: 'undefined video', condition: 'The video key holds undefined.' },
        cursorUndefined: {
          label: 'undefined cursor',
          condition: 'The cursor key holds undefined.',
        },
        unknownKey: {
          label: 'unknown key',
          condition: 'A video request also supplies a language.',
        },
        array: { label: 'array', condition: 'An array wraps the video request.' },
      },
    },
    publicSchema: {
      id: 'unit.getVideoTranscriptInputSchema.publicSchema',
      title: 'publishes the same input constraints to MCP clients',
      condition: 'The input schema is converted to JSON Schema.',
      expectedResult:
        'Lists only video and cursor as described strings. Exactly one property is allowed, either key may be omitted, and extra keys are forbidden.',
    },
    parsedType: {
      id: 'unit.getVideoTranscriptInputSchema.parsedType',
      title: 'narrows the parsed arguments to one video or one cursor',
      condition: 'TypeScript checks the parsed value and the public handler input type.',
      expectedResult:
        'Both types accept either string alone and exclude both keys, neither key, and an explicitly undefined alternate.',
    },
  },
} satisfies CaseSuite
