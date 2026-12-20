import type { CaseSuite } from '#test/cases/types'

export const resolveSubscriptionPageRequestSuite = {
  testFile: 'test/unit/tools/listMySubscriptions/resolveSubscriptionPageRequest.test.ts',
  cases: {
    valid: {
      id: 'unit.resolveSubscriptionPageRequest.valid',
      title: 'supports a first page and a cursor alone',
      condition: 'The client omits arguments, chooses any order or continues with one cursor.',
      expectedResult:
        'Input validation matches JSON Schema for wire values. Missing first-page values default to relevance, 50 and 500. Explicit undefined is rejected.',
    },
    invalid: {
      id: 'unit.resolveSubscriptionPageRequest.invalid',
      title: 'rejects invalid first-page and mixed inputs',
      condition: 'A listing input violates the public contract.',
      expectedResult: 'Runtime and JSON Schema validation reject the object before authorization.',
      patterns: {
        zero: {
          label: 'zero size',
          condition: 'The size is zero.',
        },
        over: {
          label: 'too many',
          condition: 'The size is 51.',
        },
        fraction: {
          label: 'fraction',
          condition: 'The size is fractional.',
        },
        stringSize: {
          label: 'coercion',
          condition: 'The size is a string.',
        },
        unread: {
          label: 'API order',
          condition: 'The caller passes unread.',
        },
        negative: {
          label: 'negative limit',
          condition: 'The text limit is below minus one.',
        },
        unsafe: {
          label: 'unsafe limit',
          condition: 'The text limit exceeds safe integer precision.',
        },
        nullValue: {
          label: 'null limit',
          condition: 'The text limit is null.',
        },
        unknown: {
          label: 'channel override',
          condition: 'The caller supplies a channel ID.',
        },
        order: {
          label: 'cursor and order',
          condition: 'The cursor comes with an order.',
        },
        size: {
          label: 'cursor and size',
          condition: 'The cursor comes with a size.',
        },
        text: {
          label: 'cursor and text',
          condition: 'The cursor comes with a description limit.',
        },
        cursor: {
          label: 'null cursor',
          condition: 'The cursor value is null.',
        },
      },
    },
    roundTrip: {
      id: 'unit.resolveSubscriptionPageRequest.roundTrip',
      title: 'round trips a canonical cursor',
      condition: 'The token includes spaces, punctuation and a non-ASCII character.',
      expectedResult:
        'The URL-safe encoding matches the documented field order and restores every condition and the prior subscriber.',
    },
    fields: {
      id: 'unit.resolveSubscriptionPageRequest.fields',
      title: 'checks all continuation fields',
      condition: 'The cursor contains invalid JSON field values.',
      expectedResult:
        'Encoding rejects the invalid payload and resolving its raw encoding returns 2017.',
      patterns: {
        version: {
          label: 'unsupported version',
          condition: 'Version two is supplied.',
        },
        tool: {
          label: 'wrong tool',
          condition: 'The cursor names search.',
        },
        id: {
          label: 'bad ID',
          condition: 'The channel is invalid.',
        },
        missing: {
          label: 'missing condition',
          condition: 'The text limit is omitted.',
        },
        token: {
          label: 'empty token',
          condition: 'The token is empty.',
        },
        text: {
          label: 'text limit',
          condition: 'The text limit is too low.',
        },
        order: {
          label: 'internal order',
          condition: 'The value unread is supplied.',
        },
        size: {
          label: 'large size',
          condition: 'The requested size is 51.',
        },
        extra: {
          label: 'unknown key',
          condition: 'The cursor includes a count.',
        },
      },
    },
    encoding: {
      id: 'unit.resolveSubscriptionPageRequest.encoding',
      title: 'requires canonical encoding',
      condition: 'The supplied string is not an issued representation.',
      expectedResult: 'Resolution returns 2017 with no payload.',
      patterns: {
        empty: {
          label: 'empty',
          condition: 'The cursor is empty.',
        },
        punctuation: {
          label: 'alphabet',
          condition: 'The cursor uses invalid characters.',
        },
        badJson: {
          label: 'invalid JSON',
          condition: 'The JSON is incomplete.',
        },
        padding: {
          label: 'padding',
          condition: 'The string includes padding.',
        },
        whitespace: {
          label: 'whitespace',
          condition: 'The JSON ends with a space.',
        },
        order: {
          label: 'field order',
          condition: 'The fields appear in reverse order.',
        },
      },
    },
  },
} as const satisfies CaseSuite
