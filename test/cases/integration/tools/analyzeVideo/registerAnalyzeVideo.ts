import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the video analysis tool. */
export const registerAnalyzeVideoSuite = {
  testFile: 'test/integration/tools/analyzeVideo/registerAnalyzeVideo.test.ts',
  cases: {
    definition: {
      id: 'integration.registerAnalyzeVideo.definition',
      title: 'publishes the read-only analysis tool and its contract',
      condition: 'An SDK client lists the tools after registering the analysis tool.',
      expectedResult:
        'One tool has only the read-only annotation, describes the cheaper tools, billing, continuation, and evidence times, publishes the six input keys with video and question required and the six result fields, and starts neither the handler nor the analyzer.',
    },
    dispatch: {
      id: 'integration.registerAnalyzeVideo.dispatch',
      title: 'runs the handler with the validated arguments and shared dependencies',
      condition: 'An MCP client calls the tool with valid arguments.',
      expectedResult:
        'The injected runner receives the tool name and request signal. The handler receives the arguments, the same dependencies and signal, and the client receives the result as structured content and JSON text.',
      patterns: {
        required: { label: 'required keys', condition: 'Only video and question are present.' },
        all: {
          label: 'all keys',
          condition: 'The range, frames per second, and media resolution are also present.',
        },
      },
    },
    invalidInput: {
      id: 'integration.registerAnalyzeVideo.invalidInput',
      title: 'rejects invalid arguments before dispatch',
      condition: 'The client sends arguments that violate the published input schema.',
      expectedResult:
        'The SDK returns an input validation error before invoking the runner or handler.',
      patterns: {
        missingQuestion: { label: 'missing question', condition: 'Only video is present.' },
        blankQuestion: {
          label: 'blank question',
          condition: 'The question contains only whitespace.',
        },
        extra: { label: 'unknown key', condition: 'An extra key accompanies valid arguments.' },
        wrongType: { label: 'wrong type', condition: 'startSeconds is a string.' },
      },
    },
    publicFailure: {
      id: 'integration.registerAnalyzeVideo.publicFailure',
      title: 'returns the public analysis failure through the runner',
      condition: 'The handler reports that no Gemini API key is configured.',
      expectedResult:
        'The MCP error contains the public message and code without structured content.',
    },
    invalidOutput: {
      id: 'integration.registerAnalyzeVideo.invalidOutput',
      title: 'rejects a successful result with an invalid field',
      condition:
        'The handler returns a successful result whose evidence starts at a negative time.',
      expectedResult: 'The SDK rejects the result using the registered output schema.',
    },
    cancellation: {
      id: 'integration.registerAnalyzeVideo.cancellation',
      title: 'forwards a client cancellation to the running handler',
      condition: 'The client aborts a request after the handler starts and before it returns.',
      expectedResult:
        'The client request rejects and the signal observed by the handler is aborted.',
    },
  },
} as const satisfies CaseSuite
