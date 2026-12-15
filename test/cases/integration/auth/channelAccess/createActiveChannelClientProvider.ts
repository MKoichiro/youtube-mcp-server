import type { CaseSuite } from '#test/cases/types'

/** Verify that each operation gets a client with the required access for the selected channel. */
export const createActiveChannelClientProviderSuite = {
  testFile: 'test/integration/auth/channelAccess/createActiveChannelClientProvider.test.ts',
  cases: {
    rotated: {
      id: 'integration.createActiveChannelClientProvider.rotated',
      title: 'reuses the token for the grant saved after rotation',
      condition:
        'The factory is created before two list requests. The first refresh rotates the token and sets an expiry.',
      expectedResult:
        'Creation performs no store read or HTTP request. Both requests read the store, refresh only once and use distinct clients with the same access token to list playlists.',
    },
    writeAfterConsent: {
      id: 'integration.createActiveChannelClientProvider.writeAfterConsent',
      title: 'uses the same version 1 grant before and after write consent and on restart',
      condition:
        'The provider caches read-only access. Login exchanges a code without a refresh token and verifies the original stored token for the same channel.',
      expectedResult:
        'A playlist read succeeds before consent and a write returns 3233 with no YouTube POST. After consent, the running provider and a new provider each refresh the same grant once and send an insert with their own write token. The running provider reuses its token for later requests and the store is never rewritten.',
    },
    commentWriteMismatch: {
      id: 'integration.createActiveChannelClientProvider.commentWriteMismatch',
      title: 'rejects a different comment author before the first token refresh',
      condition: 'The first write specifies a registered channel other than the selected channel.',
      expectedResult:
        'Returns 3237 after one store read without locking the store or sending any Google request.',
    },
    commentWriteAfterSwitch: {
      id: 'integration.createActiveChannelClientProvider.commentWriteAfterSwitch',
      title: 'distinguishes a new author mismatch from a selection change during a request',
      condition:
        'A write obtains a client for the first channel. Another channel is selected before the next write for the first channel.',
      expectedResult:
        'The next write returns 3237 and the original client reports 3210 on confirmation. Only the initial token refresh reaches Google.',
    },
    commentsAfterConsent: {
      id: 'integration.createActiveChannelClientProvider.commentsAfterConsent',
      title: 'rechecks a cached read-only grant for comments before and after consent',
      condition:
        'The provider caches read-only access. Its first comment refresh still grants read-only access. Login then obtains the force-ssl scope for the same stored grant.',
      expectedResult:
        'The first comment request refreshes once and returns 3236. Ordinary reads reuse the refreshed token. After consent, the provider refreshes the same grant once for comments and reuses that bearer token on the next comment request.',
    },
    commentsAfterChannelSwitch: {
      id: 'integration.createActiveChannelClientProvider.commentsAfterChannelSwitch',
      title: 'uses the newly selected channel grant for comment access and confirmation',
      condition:
        'The first channel has a cached token with comment access. The second channel is selected and its refresh token yields read-only access, then the force-ssl scope.',
      expectedResult:
        'The first client reports 3210 on confirmation. Both later requests refresh the second grant. The first returns 3236 and the next returns a client with the second channel ID and bearer token whose selection check succeeds.',
    },
    readAfterFailedConsent: {
      id: 'integration.createActiveChannelClientProvider.readAfterFailedConsent',
      title: 'reads with the existing registration after write consent fails',
      condition:
        'While the server has a cached read token, login refreshes the original grant and Google provides a replacement for the same channel.',
      expectedResult:
        'Login fails after saving only the verified replacement. The running provider refreshes with that replacement and uses the resulting read token to list playlists.',
      patterns: {
        cancelled: {
          label: 'login cancelled during refresh',
          condition: 'The caller cancels during refresh. Login returns 3208.',
        },
        denied: {
          label: 'insufficient refreshed access',
          condition: 'The refresh grants only read access. Login returns 3233.',
        },
      },
    },
    writeDeniedAfterRotation: {
      id: 'integration.createActiveChannelClientProvider.writeDeniedAfterRotation',
      title: 'saves the rotated grant before reporting insufficient write access',
      condition:
        'A write request encounters a cached read-only token. Google rotates the refresh token but still grants only read access.',
      expectedResult:
        'The write request refreshes once and returns 3233 with the replacement already saved. A following read uses the new access token without another refresh.',
    },
    writeWithoutYoutubeAccess: {
      id: 'integration.createActiveChannelClientProvider.writeWithoutYoutubeAccess',
      title: 'preserves the missing YouTube scope error for a write request',
      condition:
        'A write request encounters a cached read-only token. Google returns a token with only an unrelated scope.',
      expectedResult:
        'The write request makes one refresh request, returns AUTH_SCOPE_NOT_GRANTED (3227) and leaves the stored grant untouched.',
    },
    changed: {
      id: 'integration.createActiveChannelClientProvider.changed',
      title: 'refreshes using the currently selected grant',
      condition:
        'A store change precedes the next request while the previous access token is still valid.',
      expectedResult:
        'The refresh POST uses the current client settings and selected refresh token. Each prepared client sends its own bearer token even when the earlier client is used last.',
      patterns: {
        channel: {
          label: 'channel switch',
          condition: 'The active channel changes from the first registration to the second.',
        },
        token: {
          label: 'same channel with a replacement grant',
          condition: 'Only the refresh token of the selected channel changes.',
        },
        clientId: { label: 'different client ID', condition: 'Only the OAuth client ID changes.' },
        clientSecret: {
          label: 'different client secret',
          condition: 'Only the OAuth client secret changes.',
        },
      },
    },
    confirmSelection: {
      id: 'integration.createActiveChannelClientProvider.confirmSelection',
      title: 'checks the channel selected for each request on demand',
      condition:
        'Two requests select different channels and receive tokens with no expiry. Both check their selection after the switch.',
      expectedResult:
        'Each confirmation reads the store once. The earlier request returns 3210 and the later one succeeds, with no extra lock or token request.',
    },
    confirmCancellation: {
      id: 'integration.createActiveChannelClientProvider.confirmCancellation',
      title: 'uses the original request signal even when reusing the token',
      condition:
        'Two requests use the same token. The second request is cancelled before either one confirms the channel.',
      expectedResult:
        'The second confirmation rejects with its own reason before reading. The first reads once and succeeds without refreshing the token.',
    },
    confirmStoreFailure: {
      id: 'integration.createActiveChannelClientProvider.confirmStoreFailure',
      title: 'returns the store failure and reads again on the next confirmation',
      condition: 'The first confirmation reads a locked store and the next read succeeds.',
      expectedResult:
        'Returns the identical locked result and then succeeds for the same channel, with no additional token request.',
    },
    metadata: {
      id: 'integration.createActiveChannelClientProvider.metadata',
      title: 'keeps an access token across unrelated changes to the record',
      condition:
        'The selected channel is renamed and its position changes. The other channel receives a new refresh token.',
      expectedResult:
        'Reads the record for the second request and sends the original bearer token without another refresh.',
    },
    expiry: {
      id: 'integration.createActiveChannelClientProvider.expiry',
      title: 'refreshes exactly when the saved token expires',
      condition:
        'A second request starts one millisecond before the expiry, and a third starts exactly at the expiry.',
      expectedResult:
        'The second request uses the original bearer token. The third refreshes and sends the new bearer token.',
    },
    unknownExpiry: {
      id: 'integration.createActiveChannelClientProvider.unknownExpiry',
      title: 'uses a token with no expiry for the current request only',
      condition: 'The first refresh succeeds without expires_in and the grant stays selected.',
      expectedResult:
        'The first playlist request uses the token. The next request refreshes and sends the replacement access token.',
    },
    independent: {
      id: 'integration.createActiveChannelClientProvider.independent',
      title: 'keeps tokens local to the provider instance',
      condition: 'Two providers use the same OS store and the same selected registration.',
      expectedResult:
        'Each provider refreshes once, and another request on the first provider still uses its own token.',
    },
  },
} as const satisfies CaseSuite
