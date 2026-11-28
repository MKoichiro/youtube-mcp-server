import type { CaseSuite } from '#test/cases/types'

/** Validate OS store records in normal operation and during bulk disconnection. */
export const authStoreStateSuite = {
  testFile: 'test/unit/auth/store/authStoreState.test.ts',
  cases: {
    validState: {
      id: 'unit.authStoreState.validState',
      title: 'restores a valid stored state from JSON',
      condition: 'The serialized state follows the rules for its status.',
      expectedResult: 'Restores the same settings, registrations or pending tokens, and selection.',
      patterns: {
        empty: {
          label: 'settings only',
          condition: 'No channel is registered and no channel is selected.',
        },
        firstSelected: {
          label: 'first channel selected',
          condition: 'The first of two channels is selected. The second has no display name.',
        },
        sameName: {
          label: 'same display name',
          condition: 'Both registrations have the same display name and the second ID is selected.',
        },
        unnamedSelected: {
          label: 'selected channel without a name',
          condition: 'The selected channel has a verified ID and a null display name.',
        },
        revoking: {
          label: 'two pending tokens',
          condition: 'Two tokens are pending and the selection is null.',
        },
        lastToken: {
          label: 'one pending token',
          condition: 'One token remains pending after partial revocation.',
        },
      },
    },
    invalidSelection: {
      id: 'unit.authStoreState.invalidSelection',
      title: 'rejects an inconsistent channel selection',
      condition: 'A ready state has a selection or registrations that are inconsistent.',
      expectedResult: 'State validation fails.',
      patterns: {
        unregistered: {
          label: 'unknown selected ID',
          condition: 'The selected ID is absent from two existing registrations.',
        },
        noRegistrations: {
          label: 'selected ID with no registrations',
          condition: 'A channel is selected from an empty list.',
        },
        noSelection: {
          label: 'no selected ID',
          condition: 'There are registrations but the selected ID is null.',
        },
        duplicateId: {
          label: 'duplicate channel ID',
          condition: 'Two registrations have different token values but share one ID.',
        },
      },
    },
    invalidRegistration: {
      id: 'unit.authStoreState.invalidRegistration',
      title: 'rejects an invalid channel registration',
      condition: 'A valid channel is selected and a second registration has an invalid field.',
      expectedResult: 'State validation fails because the registration is invalid.',
      patterns: {
        missingName: {
          label: 'missing display name field',
          condition: 'The display name field is absent.',
        },
        blankName: {
          label: 'blank display name',
          condition: 'The display name contains only spaces.',
        },
        missingToken: {
          label: 'missing refresh token',
          condition: 'The refresh token field is absent.',
        },
        emptyToken: {
          label: 'empty refresh token',
          condition: 'The refresh token is an empty string.',
        },
        tokenWithWhitespace: {
          label: 'whitespace in refresh token',
          condition: 'The refresh token contains an internal space.',
        },
        idWithWhitespace: {
          label: 'whitespace in channel ID',
          condition: 'The second registration contains a space in its channel ID.',
        },
        unknownField: {
          label: 'extra registration field',
          condition: 'The registration also contains an access token.',
        },
      },
    },
    invalidState: {
      id: 'unit.authStoreState.invalidState',
      title: 'rejects an invalid stored state',
      condition:
        'The stored state has an invalid field or a set of fields incompatible with its status.',
      expectedResult: 'State validation fails.',
      patterns: {
        unknownVersion: {
          label: 'unknown version',
          condition: 'The format version is unsupported.',
        },
        unknownStatus: { label: 'unknown status', condition: 'The status is unsupported.' },
        clientConfig: {
          label: 'invalid client settings',
          condition: 'The client secret is absent.',
        },
        missingSelection: {
          label: 'missing selection field',
          condition: 'A ready state omits the selected ID field.',
        },
        readyWithPending: {
          label: 'ready with pending tokens field',
          condition: 'A ready state includes an empty list of tokens pending revocation.',
        },
        revokingWithChannels: {
          label: 'revoking with registrations',
          condition: 'A revoking state includes channel registrations.',
        },
        revokingWithSelection: {
          label: 'revoking with a selected channel',
          condition: 'A revoking state selects a channel.',
        },
        missingPending: {
          label: 'missing pending tokens field',
          condition: 'A revoking state omits the pending tokens field.',
        },
        noPendingTokens: {
          label: 'empty pending tokens',
          condition: 'A revoking state has no pending tokens.',
        },
        invalidPendingToken: {
          label: 'invalid pending token',
          condition: 'One of the pending tokens is empty.',
        },
        unknownField: {
          label: 'extra state field',
          condition: 'A ready state includes an unknown top-level field.',
        },
      },
    },
  },
} as const satisfies CaseSuite
