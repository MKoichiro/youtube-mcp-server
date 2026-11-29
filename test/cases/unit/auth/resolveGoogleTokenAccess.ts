import type { CaseSuite } from '#test/cases/types'

/** Resolve access from reported scopes or a lookup of the same access token. */
export const resolveGoogleTokenAccessSuite = {
  testFile: 'test/unit/auth/resolveGoogleTokenAccess.test.ts',
  cases: {
    reported: {
      id: 'unit.resolveGoogleTokenAccess.reported',
      title: 'uses scopes from the token response',
      condition: 'Google included supported scopes in the response.',
      expectedResult: 'Returns the indicated access without a lookup.',
      patterns: {
        read: {
          label: 'read-only',
          condition: 'Only the read scope is present.',
          expectedResult: 'Returns readOnly without a lookup.',
        },
        both: {
          label: 'both scopes',
          condition: 'Both read and write scopes are present.',
          expectedResult: 'Returns readWrite without a lookup.',
        },
      },
    },
    reportedDenied: {
      id: 'unit.resolveGoogleTokenAccess.reportedDenied',
      title: 'rejects insufficient reported scopes without a lookup',
      condition: 'Google supplied a list without a supported scope.',
      expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) without calling getTokenInfo.',
      patterns: {
        empty: {
          label: 'empty list',
          condition: 'The list is empty.',
        },
        unrelated: {
          label: 'unrelated scope',
          condition: 'The only entry is an email scope.',
        },
      },
    },
    lookup: {
      id: 'unit.resolveGoogleTokenAccess.lookup',
      title: 'uses the scopes returned by token lookup',
      condition: 'Google omitted scopes from the original token response.',
      expectedResult:
        'Looks up the original access token once and returns the corresponding access.',
      patterns: {
        read: {
          label: 'read-only',
          condition: 'The lookup returns only the read scope.',
          expectedResult: 'One lookup yields readOnly.',
        },
        both: {
          label: 'both scopes',
          condition: 'The lookup returns the write and read scopes.',
          expectedResult: 'One lookup yields readWrite.',
        },
      },
    },
    lookupDenied: {
      id: 'unit.resolveGoogleTokenAccess.lookupDenied',
      title: 'rejects insufficient scopes returned by the lookup',
      condition: 'Google omitted scopes and the lookup gives no supported grant.',
      expectedResult:
        'Looks up the original access token once and returns AUTH_SCOPE_NOT_GRANTED (3227).',
      patterns: {
        empty: {
          label: 'empty list',
          condition: 'The lookup returns an empty list.',
        },
        unrelated: {
          label: 'unrelated scope',
          condition: 'The lookup returns only an email scope.',
        },
      },
    },
    malformed: {
      id: 'unit.resolveGoogleTokenAccess.malformed',
      title: 'rejects malformed lookup scopes',
      condition: 'The original response omitted scopes and the SDK returns invalid scope data.',
      expectedResult:
        'Looks up the original access token once and returns AUTH_SCOPE_NOT_GRANTED (3227).',
      patterns: {
        string: {
          label: 'single string',
          condition: 'The write scope is returned as a string.',
        },
        mixed: {
          label: 'mixed array',
          condition: 'A numeric entry accompanies a valid write scope.',
        },
      },
    },
    aborted: {
      id: 'unit.resolveGoogleTokenAccess.aborted',
      title: 'honors cancellation before resolving access',
      condition: 'The signal is already aborted.',
      expectedResult: 'Rejects with the original abort reason and skips the lookup.',
      patterns: {
        reported: {
          label: 'reported scopes',
          condition: 'The original response includes the write scope.',
        },
        omitted: {
          label: 'omitted scopes',
          condition: 'The original response omits scopes.',
        },
      },
    },
    abortedDuringLookup: {
      id: 'unit.resolveGoogleTokenAccess.abortedDuringLookup',
      title: 'honors cancellation before using a lookup result',
      condition:
        'The signal is aborted during the lookup and the SDK then returns the write scope.',
      expectedResult: 'Looks up the original access token once and rejects with the abort reason.',
    },
    lookupError: {
      id: 'unit.resolveGoogleTokenAccess.lookupError',
      title: 'propagates a lookup failure',
      condition: 'The SDK rejects while looking up the access token.',
      expectedResult: 'Looks up the original access token once and propagates the same error.',
    },
  },
} as const satisfies CaseSuite
