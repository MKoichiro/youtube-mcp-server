import type { CaseSuite } from '#test/cases/types'

/** 実際の SDK で，保管された認可と期限が要求専用の一覧クライアントに反映されることを検証する． */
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
