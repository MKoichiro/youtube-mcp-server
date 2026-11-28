import type { CaseSuite } from '#test/cases/types'

/** Verify conversions between the Google connection state and JSON used by the store. */
export const authStoreStateCodecSuite = {
  testFile: 'test/unit/auth/store/authStoreStateCodec.test.ts',
  cases: {
    roundTrip: {
      id: 'unit.authStoreStateCodec.roundTrip',
      title: 'encodes the stored JSON and restores the complete state',
      condition: 'A valid authorization state is passed through encoding and decoding.',
      expectedResult: 'The JSON holds the original values and decoding restores the same state.',
      patterns: {
        empty: { label: 'settings only', condition: 'The client has no registered channels.' },
        selected: {
          label: 'selected channel',
          condition: 'The selected channel has a display name with quotes and a newline.',
        },
        revoking: {
          label: 'revocation in progress',
          condition: 'The pending token list must survive a restart.',
        },
      },
    },
    validatedFields: {
      id: 'unit.authStoreStateCodec.validatedFields',
      title: 'uses the validated fields when encoding and decoding',
      condition: 'The client configuration contains an additional field that its schema strips.',
      expectedResult:
        'Neither the encoded JSON nor the decoded state includes the additional field.',
    },
    inconsistentState: {
      id: 'unit.authStoreStateCodec.inconsistentState',
      title: 'returns a fixed state error for inconsistent registrations',
      condition: 'The fields have valid types but their values violate a state rule.',
      expectedResult:
        'Encoding and decoding return AUTH_STORE_RECORD_INVALID (3207) with only the invalid-state reason and no cause.',
      patterns: {
        unregisteredSelection: {
          label: 'unregistered selection',
          condition: 'The selected channel is outside the registration list.',
        },
        exhaustedRevocation: {
          label: 'no pending revocation',
          condition: 'The state is revoking but has no pending tokens.',
        },
      },
    },
    malformedJson: {
      id: 'unit.authStoreStateCodec.malformedJson',
      title: 'returns a fixed JSON error for malformed stored text',
      condition: 'The text read from storage cannot be parsed as JSON.',
      expectedResult:
        'Returns AUTH_STORE_RECORD_INVALID (3207) with only the invalid-json reason, no parser cause, and no secret in the message.',
      patterns: {
        emptyText: { label: 'empty stored text', condition: 'The stored string is empty.' },
        truncated: {
          label: 'truncated credential',
          condition: 'An input with a synthetic secret is cut off inside a JSON string.',
        },
      },
    },
    invalidDocument: {
      id: 'unit.authStoreStateCodec.invalidDocument',
      title: 'returns a fixed state error for a valid JSON document with an invalid shape',
      condition: 'The stored JSON parses but cannot represent a valid persisted state.',
      expectedResult:
        'Returns AUTH_STORE_RECORD_INVALID (3207) with only the invalid-state reason, no validation cause, and no secret or refresh token in the message.',
      patterns: {
        null: { label: 'JSON null', condition: 'The stored text is the JSON literal null.' },
        missingConfig: {
          label: 'missing settings',
          condition: 'A ready state has no client configuration.',
        },
        unexpectedField: {
          label: 'sensitive unknown field',
          condition: 'A synthetic secret appears as an unexpected top-level key.',
        },
      },
    },
    unexpectedException: {
      id: 'unit.authStoreStateCodec.unexpectedException',
      title: 'propagates an unexpected parser exception unchanged',
      condition: 'The JSON parser throws an exception other than a syntax error.',
      expectedResult: 'Decoding throws the original exception.',
    },
  },
} as const satisfies CaseSuite
