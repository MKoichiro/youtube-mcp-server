import type { CaseSuite } from '#test/cases/types'

/** Validate tokens and granted scopes from Google's authorization code exchange. */
export const parseGoogleLoginTokensSuite = {
  testFile: 'test/unit/auth/login/parseGoogleLoginTokens.test.ts',
  cases: {
    issued: {
      id: 'unit.parseGoogleLoginTokens.issued',
      title: 'returns only the access and refresh tokens',
      condition:
        'The mixed-case Bearer response includes the requested scope among other scopes, a refresh token, an ID token and an expiration date.',
      expectedResult:
        'Returns the access token and refresh token unchanged in their respective fields.',
    },
    noRefresh: {
      id: 'unit.parseGoogleLoginTokens.noRefresh',
      title: 'accepts an access token without a newly issued refresh token',
      condition: 'The access token and token type are valid.',
      expectedResult: 'Returns the access token and a null refresh token.',
      patterns: {
        omitted: {
          label: 'absent field',
          condition: 'The response includes only the requested scope and omits the refresh token.',
        },
        null: {
          label: 'explicit null',
          condition: 'The refresh token is null and scope is omitted.',
        },
        undefined: {
          label: 'explicit undefined',
          condition: 'The refresh token is undefined and scope is omitted.',
        },
      },
    },
    malformed: {
      id: 'unit.parseGoogleLoginTokens.malformed',
      title: 'rejects an invalid token response',
      condition: 'The SDK token data does not match the required format.',
      expectedResult:
        'Returns an AppError named AUTH_TOKEN_RESPONSE_INVALID (3226) with empty params and no cause.',
      patterns: {
        missingResponse: { label: 'null response', condition: 'The token data is null.' },
        array: { label: 'array', condition: 'The token data is inside an array.' },
        wrappedResponse: {
          label: 'wrapped tokens',
          condition: 'The complete SDK result is supplied instead of its tokens field.',
        },
        missingType: { label: 'absent type', condition: 'The token type is absent.' },
        otherType: { label: 'different type', condition: 'The token type is Basic.' },
        missingAccess: { label: 'absent access token', condition: 'The access token is absent.' },
        emptyAccess: { label: 'empty access token', condition: 'The access token is empty.' },
        spaceInAccess: {
          label: 'space inside access token',
          condition: 'The access token contains an internal space.',
        },
        numericAccess: {
          label: 'numeric access token',
          condition: 'The access token is a number.',
        },
        emptyRefresh: { label: 'empty refresh token', condition: 'The refresh token is empty.' },
        spaceInRefresh: {
          label: 'whitespace after refresh token',
          condition: 'The refresh token ends with a line feed.',
        },
        numericRefresh: {
          label: 'numeric refresh token',
          condition: 'The refresh token is a number.',
        },
        emptyScope: { label: 'empty scope', condition: 'The scope is an empty string.' },
        nullScope: { label: 'null scope', condition: 'The scope field contains null.' },
      },
    },
    deniedScope: {
      id: 'unit.parseGoogleLoginTokens.deniedScope',
      title: 'requires an exact match for the requested scope',
      condition: 'The response includes tokens and an explicit scope string.',
      expectedResult:
        'Returns an AppError named AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
      patterns: {
        other: { label: 'other scope', condition: 'Only a different scope is present.' },
        substring: {
          label: 'longer scope',
          condition: 'The requested scope is a prefix of a different scope.',
        },
        wrongCase: {
          label: 'different case',
          condition: 'The granted scope differs in letter case.',
        },
        tab: {
          label: 'tab separator',
          condition: 'A tab separates the requested scope from another scope.',
        },
      },
    },
  },
} as const satisfies CaseSuite
