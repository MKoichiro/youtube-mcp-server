import type { CaseSuite } from '#test/cases/types'

/** 使用先を選択できる登録状態と，選択できない場合の復帰案内を検証するケース． */
export const requireSelectableChannelStateSuite = {
  testFile: 'test/unit/auth/channelSelection/requireSelectableChannelState.test.ts',
  cases: {
    registered: {
      id: 'unit.requireSelectableChannelState.registered',
      title: 'returns the complete registered state',
      condition: 'Two channels are registered and the second one is active.',
      expectedResult:
        'The success result holds the settings, both registrations and the active ID.',
    },
    noRegistration: {
      id: 'unit.requireSelectableChannelState.noRegistration',
      title: 'reports the login command for the available client settings',
      condition: 'No channel registration is available.',
      expectedResult: 'Returns AUTH_CONNECTION_REQUIRED (3201) with the matching login command.',
      patterns: {
        missing: { label: 'missing record', condition: 'The store has no record.' },
        empty: { label: 'empty ready state', condition: 'Only the client settings remain.' },
      },
    },
    revoking: {
      id: 'unit.requireSelectableChannelState.revoking',
      title: 'rejects a record with pending revocation',
      condition: 'The store still has a refresh token pending revocation.',
      expectedResult: 'Returns AUTH_REVOCATION_IN_PROGRESS (3209) with empty params and no cause.',
    },
  },
} as const satisfies CaseSuite
