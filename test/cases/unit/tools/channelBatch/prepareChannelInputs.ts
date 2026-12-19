import type { CaseSuite } from '#test/cases/types'

/** Batch input validation, options and target selection for the two detail tools. */
export const prepareChannelInputsSuite = {
  testFile: 'test/unit/tools/channelBatch/prepareChannelInputs.test.ts',
  cases: {
    defaults: {
      id: 'unit.prepareChannelInputs.defaults',
      title: 'accepts the smallest inputs and resolves shared defaults',
      condition: 'The public tool has one target and the owner tool has no arguments.',
      expectedResult:
        'Both tools request original descriptions limited to 500 characters without translations.',
    },
    settings: {
      id: 'unit.prepareChannelInputs.settings',
      title: 'accepts shared settings',
      condition: 'The caller explicitly requests translations.',
      expectedResult: 'The limit passes through and zero alone omits descriptions.',
      patterns: {
        omit: {
          label: 'zero',
          condition: 'The limit is zero.',
        },
        full: {
          label: 'full text',
          condition: 'The limit is minus one.',
        },
        short: {
          label: 'positive',
          condition: 'The limit is one.',
        },
      },
    },
    invalid: {
      id: 'unit.prepareChannelInputs.invalid',
      title: 'rejects malformed public input before normalization',
      condition: 'The public request has an invalid shape.',
      expectedResult: 'Both Zod and the published input schema reject it.',
      patterns: {
        missing: {
          label: 'no targets',
          condition: 'The channels key is missing.',
        },
        empty: {
          label: 'empty array',
          condition: 'There are no targets.',
        },
        scalar: {
          label: 'single string',
          condition: 'The argument is not an array.',
        },
        tooMany: {
          label: '51 strings',
          condition: 'All 51 entries refer to the same handle.',
        },
        wrongType: {
          label: 'non-string',
          condition: 'One entry is a number.',
        },
        overrides: {
          label: 'per-entry options',
          condition: 'An entry is an object containing its own limit.',
        },
        unknown: {
          label: 'unknown key',
          condition: 'The input includes an extra key.',
        },
      },
    },
    invalidOptions: {
      id: 'unit.prepareChannelInputs.invalidOptions',
      title: 'rejects invalid settings on either tool',
      condition: 'An invalid option is supplied with otherwise valid input.',
      expectedResult: 'The public and owner schemas reject it without coercion.',
      patterns: {
        flag: {
          label: 'flag string',
          condition: 'The flag is a string.',
        },
        missingFlag: {
          label: 'null flag',
          condition: 'The flag is null.',
        },
        fraction: {
          label: 'fractional limit',
          condition: 'The limit is not an integer.',
        },
        negative: {
          label: 'negative limit',
          condition: 'The limit is below minus one.',
        },
        unsafe: {
          label: 'out of range',
          condition: 'The limit is larger than the safe integer range.',
        },
        stringLimit: {
          label: 'limit string',
          condition: 'The limit is a string.',
        },
        nullLimit: {
          label: 'null limit',
          condition: 'The limit is null.',
        },
        extra: {
          label: 'unexpected key',
          condition: 'A language is specified.',
        },
      },
    },
    owner: {
      id: 'unit.prepareChannelInputs.owner',
      title: 'rejects channel selection on the owner tool',
      condition: 'A caller supplies channels to the owner tool.',
      expectedResult: 'Both input validators reject the request.',
    },
    normalize: {
      id: 'unit.prepareChannelInputs.normalize',
      title: 'keeps the original positions but deduplicates normalized targets',
      condition:
        'A batch mixes IDs and handles with home, tab and encoded URLs, invalid references and case variants.',
      expectedResult:
        'Only identical normalized names are grouped and each unsupported reference keeps error 2009.',
    },
    boundary: {
      id: 'unit.prepareChannelInputs.boundary',
      title: 'counts handles after normalization',
      condition: 'Fifty inputs contain ten distinct handles plus URL duplicates.',
      expectedResult:
        'The request is accepted with ten distinct handle targets and fifty positions.',
    },
    overflow: {
      id: 'unit.prepareChannelInputs.overflow',
      title: 'reports the actual distinct handle count without exposing references',
      condition: 'A batch contains IDs, an invalid reference, URLs and duplicate handles.',
      expectedResult:
        'The entire batch fails with 2016, the actual count, the limit and guidance to split.',
      patterns: {
        eleven: {
          label: 'one over',
          condition: 'There are eleven distinct handles.',
        },
        more: {
          label: 'multiple over',
          condition: 'There are twelve distinct handles.',
        },
      },
    },
  },
} as const satisfies CaseSuite
