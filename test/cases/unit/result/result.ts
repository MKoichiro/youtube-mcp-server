import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const resultSuite = {
  testFile: 'test/unit/result/result.test.ts',
  cases: {
    successfulValue: {
      id: 'unit.result.successfulValue',
      title: 'preserves successful values',
      condition: 'A falsy or nullish value is wrapped as a success.',
      expectedResult: 'The result is exactly { ok: true, data } with the original value.',
      patterns: {
        zero: {
          label: 'zero',
          condition: 'The success value is 0.',
        },
        false: {
          label: 'false',
          condition: 'The success value is false.',
        },
        emptyString: {
          label: 'an empty string',
          condition: 'The success value is an empty string.',
        },
        null: {
          label: 'null',
          condition: 'The success value is null.',
        },
        undefined: {
          label: 'undefined',
          condition: 'The success value is undefined.',
        },
      },
    },
    successReference: {
      id: 'unit.result.successReference',
      title: 'retains the original object without cloning or changing it',
      condition: 'A frozen video object is wrapped as a success.',
      expectedResult: 'The result retains the original object without cloning or mutation.',
    },
    forwardFailureType: {
      id: 'unit.result.forwardFailureType',
      title: 'forwards a failure without data across different success types',
      condition:
        'A string result fails and its caller returns a number, optionally allowing failure data.',
      expectedResult:
        'The caller can return the original failure in either case. Its result uses AppError and the selected failure data type.',
    },
    classifiedFailure: {
      id: 'unit.result.classifiedFailure',
      title: 'creates the classified error at the detection site and preserves its original cause',
      condition:
        'A named detection function wraps a timeout with parameters and an existing cause.',
      expectedResult:
        'The failure has the expected classification, message, params, and cause; its first stack frame identifies detection rather than helper construction.',
    },
    attachFailureData: {
      id: 'unit.result.attachFailureData',
      title: 'attaches a required result body to an existing application error',
      condition: 'A timeout detected earlier is forwarded with a frozen result body.',
      expectedResult:
        'The returned failure has a required data property with the original body and retains the same error, detection stack, parameters, and cause.',
    },
    omitUndefinedFailureData: {
      id: 'unit.result.omitUndefinedFailureData',
      title: 'omits the data property when an existing error is forwarded with undefined',
      condition: 'An existing application error is passed to failure with undefined as its data.',
      expectedResult:
        'The returned failure has the type for an omitted result body, contains the same error, and has no own data property.',
    },
    fixedFailure: {
      id: 'unit.result.fixedFailure',
      title: 'accepts a fixed-message failure without options',
      condition: 'INPUT_INVALID_VIDEO is wrapped without options.',
      expectedResult: 'The failure has the expected name, empty params, and no own cause property.',
    },
    optionalFailureDetails: {
      id: 'unit.result.optionalFailureDetails',
      title: 'preserves optional response diagnostics when creating a failure',
      condition: 'YOUTUBE_RESPONSE_INVALID is wrapped with or without options and diagnostics.',
      expectedResult:
        'The failure contains the shared AppError class, the fixed public message, and the supplied params and cause.',
      patterns: {
        omittedOptions: {
          label: 'omitted options',
          condition: 'No options are provided.',
          expectedResult: 'params is empty and the cause property is absent.',
        },
        undefinedOptions: {
          label: 'explicitly undefined options',
          condition: 'The optional options argument is explicitly undefined.',
          expectedResult:
            'params is empty and the cause property is absent, as for omitted options.',
        },
        causeOnly: {
          label: 'a cause without diagnostics',
          condition: 'Only the original cause is provided.',
          expectedResult: 'params is empty and the original cause is preserved.',
        },
        withDetails: {
          label: 'structured diagnostics and a cause',
          condition: 'Structured details and the original cause are provided.',
          expectedResult: 'The supplied params and cause references are preserved.',
        },
      },
    },
    explicitFailureCause: {
      id: 'unit.result.explicitFailureCause',
      title: 'preserves explicitly provided failure causes',
      condition: 'UNEXPECTED_ERROR is wrapped with an explicit JavaScript cause.',
      expectedResult:
        'The original cause is retained as an own property and the public message remains fixed.',
      patterns: {
        null: {
          label: 'a null cause',
          condition: 'The explicit cause is null.',
        },
        undefined: {
          label: 'an undefined cause',
          condition: 'The explicit cause is undefined.',
        },
        string: {
          label: 'a string cause',
          condition: 'The explicit cause is private thrown text.',
        },
        object: {
          label: 'an object cause',
          condition: 'The explicit cause is an object with private detail.',
        },
      },
    },
  },
} as const satisfies CaseSuite
