import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the transcript tool. */
export const registerGetVideoTranscriptSuite = {
  testFile: 'test/integration/tools/getVideoTranscript/registerGetVideoTranscript.test.ts',
  cases: {
    definition: {
      id: 'integration.registerGetVideoTranscript.definition',
      title: 'publishes the read-only transcript tool and its page contract',
      condition: 'An SDK client lists the tools after registering the transcript tool.',
      expectedResult:
        'One read-only tool describes the first and following requests, publishes video with optional preferences or cursor alone, plus the successful page or no-match body, and does not start the handler.',
    },
    dispatch: {
      id: 'integration.registerGetVideoTranscript.dispatch',
      title: 'runs the handler with the validated argument and shared dependencies',
      condition: 'An MCP client calls the tool with a valid initial or continuation input.',
      expectedResult:
        'The injected runner receives the tool name and request signal. The handler receives the argument, the same dependencies and signal, and the client receives the page as structured content and JSON text.',
      patterns: {
        first: { label: 'first page', condition: 'The argument is a video URL.' },
        preferred: {
          label: 'preferences',
          condition: 'The video URL includes both optional preferences.',
        },
        next: { label: 'following page', condition: 'The argument is the previous cursor.' },
      },
    },
    invalidInput: {
      id: 'integration.registerGetVideoTranscript.invalidInput',
      title: 'rejects an invalid argument before dispatch',
      condition: 'The client sends arguments that violate the published input schema.',
      expectedResult:
        'The SDK returns an input validation error before invoking the runner or handler.',
      patterns: {
        mixed: { label: 'mixed continuation', condition: 'Languages accompany a cursor.' },
        invalidTag: {
          label: 'undetermined',
          condition: 'An undetermined tag follows a valid language.',
        },
        neither: { label: 'missing input', condition: 'Neither video nor cursor is present.' },
        both: { label: 'conflicting inputs', condition: 'Both video and cursor are present.' },
        extra: { label: 'unknown key', condition: 'An extra key accompanies a valid video.' },
        wrongType: { label: 'wrong type', condition: 'The cursor is numeric.' },
      },
    },
    publicFailure: {
      id: 'integration.registerGetVideoTranscript.publicFailure',
      title: 'returns the public transcript failure through the runner',
      condition: 'The handler reports an invalid cursor for a string argument.',
      expectedResult:
        'The MCP error contains the public message and code without structured content.',
    },
    invalidOutput: {
      id: 'integration.registerGetVideoTranscript.invalidOutput',
      title: 'rejects a successful page with an invalid field',
      condition: 'The handler returns a successful page with a negative start time.',
      expectedResult: 'The SDK rejects the page using the registered output schema.',
    },
    cancellation: {
      id: 'integration.registerGetVideoTranscript.cancellation',
      title: 'forwards a client cancellation to the running handler',
      condition: 'The client aborts a request after the handler starts and before it returns.',
      expectedResult:
        'The client request rejects and the signal observed by the handler is aborted.',
    },
  },
} as const satisfies CaseSuite
