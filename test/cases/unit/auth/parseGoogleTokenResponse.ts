import type { CaseSuite } from '#test/cases/types'

/** Parse the tokens and scopes reported by Google before checking access. */
export const parseGoogleTokenResponseSuite = {
  testFile: 'test/unit/auth/parseGoogleTokenResponse.test.ts',
  cases: {
    issued: {
      id: 'unit.parseGoogleTokenResponse.issued',
      title: 'returns the tokens and scopes from a bearer response',
      condition:
        'The mixed-case Bearer response includes access, refresh and ID tokens, an expiry date and YouTube scopes among other scopes.',
      expectedResult:
        'Returns only the access token, the refresh token and the reported scope list.',
    },
    scopes: {
      id: 'unit.parseGoogleTokenResponse.scopes',
      title: 'preserves whether Google reported scopes',
      condition: 'The response contains a valid access token and omits the refresh token.',
      expectedResult:
        'Returns the access token, a null refresh token and the indicated scope result.',
      patterns: {
        omitted: {
          label: 'omitted scope',
          condition: 'The scope field is absent.',
          expectedResult: 'The scope list is null.',
        },
        undefined: {
          label: 'undefined scope',
          condition: 'The scope field is undefined.',
          expectedResult: 'The scope list is null.',
        },
        unrelated: {
          label: 'email scope',
          condition: 'Google reports an email scope.',
          expectedResult: 'The list contains the email scope.',
        },
        read: {
          label: 'read scope',
          condition: 'Google reports the YouTube read scope.',
          expectedResult: 'The list contains the full read scope URI.',
        },
        write: {
          label: 'write scope',
          condition: 'Google reports the YouTube write scope.',
          expectedResult: 'The list contains the full write scope URI.',
        },
        spaces: {
          label: 'repeated scopes and spaces',
          condition: 'Spaces surround and separate three entries, including a repeated scope.',
          expectedResult: 'The list keeps the order and duplicate and contains no empty entries.',
        },
        blank: {
          label: 'spaces only',
          condition: 'The scope field contains only spaces.',
          expectedResult: 'The scope list is empty.',
        },
        tab: {
          label: 'tab character',
          condition: 'A tab joins two names.',
          expectedResult: 'The list contains one entry with the original tab.',
        },
      },
    },
    refresh: {
      id: 'unit.parseGoogleTokenResponse.refresh',
      title: 'preserves the refresh token when scopes are omitted',
      condition: 'The bearer response omits the scope field.',
      expectedResult: 'Returns a null scope list and the specified refresh token value.',
      patterns: {
        explicitNull: {
          label: 'null refresh token',
          condition: 'The refresh token is explicitly null.',
        },
        explicitUndefined: {
          label: 'undefined refresh token',
          condition: 'The refresh token is explicitly undefined.',
          expectedResult: 'Returns null for the refresh token and scope list.',
        },
        replacement: {
          label: 'issued refresh token',
          condition: 'A new refresh token is present.',
        },
      },
    },
    invalid: {
      id: 'unit.parseGoogleTokenResponse.invalid',
      title: 'rejects an invalid token response',
      condition: 'The SDK token data does not match the required format.',
      expectedResult: 'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) with empty params and no cause.',
      patterns: {
        nullScope: { label: 'null scope', condition: 'The scope field is null.' },
        emptyScope: {
          label: 'empty scope string',
          condition: 'The scope field is an empty string.',
        },
        arrayScope: { label: 'scope array', condition: 'The scope field is an array.' },
        missingResponse: { label: 'null response', condition: 'The token data is null.' },
        array: { label: 'array', condition: 'The token data is inside an array.' },
        wrappedResponse: {
          label: 'wrapped tokens',
          condition: 'The complete SDK result is supplied instead of its tokens field.',
        },
        missingTokens: { label: 'empty response', condition: 'The token fields are absent.' },
        missingType: { label: 'absent type', condition: 'The token type is absent.' },
        otherType: { label: 'wrong token type', condition: 'The token type is Basic.' },
        missingAccess: { label: 'absent access token', condition: 'The access token is absent.' },
        emptyAccess: {
          label: 'empty access token',
          condition: 'The access token is an empty string.',
        },
        spaceInAccess: {
          label: 'space inside access token',
          condition: 'The access token contains an internal space.',
        },
        numericAccess: {
          label: 'numeric access token',
          condition: 'The access token is a number.',
        },
        emptyRefresh: { label: 'empty refresh token', condition: 'The refresh token is empty.' },
        invalidRefresh: {
          label: 'invalid refresh token',
          condition: 'The refresh token contains a space.',
        },
        trailingNewline: {
          label: 'newline after refresh token',
          condition: 'The refresh token ends with a line feed.',
        },
        numericRefresh: {
          label: 'numeric refresh token',
          condition: 'The refresh token is a number.',
        },
      },
    },
  },
} as const satisfies CaseSuite
