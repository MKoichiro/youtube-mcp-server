import { describe, expect, it } from 'vitest'

import { requireSelectableChannelState } from '#src/auth/channelSelection/requireSelectableChannelState'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { requireSelectableChannelStateSuite } from '#test/cases/unit/auth/channelSelection/requireSelectableChannelState'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = requireSelectableChannelStateSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }
const empty = {
  version: 1,
  status: 'ready',
  clientConfig,
  channels: [],
  activeChannelId: null,
} satisfies AuthStoreState

describe('requireSelectableChannelState', () => {
  it(caseTitle(cases.registered), () => {
    const registered = {
      ...empty,
      channels: [
        { channelId: 'channel-a', displayName: null, refreshToken: 'token-a' },
        { channelId: 'channel-b', displayName: 'Second', refreshToken: 'token-b' },
      ],
      activeChannelId: 'channel-b',
    } satisfies AuthStoreState

    expect(requireSelectableChannelState(registered)).toStrictEqual(success(registered))
  })

  it.each(
    caseRows(cases.noRegistration, {
      missing: { state: null, loginCommand: 'auth login --client-file <path>' },
      empty: { state: empty, loginCommand: 'auth login' },
    }),
  )('$name', ({ data: { state, loginCommand } }) => {
    const result = requireSelectableChannelState(state)
    expectAuthFailure(result, EN.AUTH_CONNECTION_REQUIRED, 3201, { loginCommand })
  })

  it(caseTitle(cases.revoking), () => {
    const result = requireSelectableChannelState({
      version: 1,
      status: 'revoking',
      clientConfig,
      activeChannelId: null,
      pendingRefreshTokens: ['pending-token'],
    })
    expectAuthFailure(result, EN.AUTH_REVOCATION_IN_PROGRESS, 3209)
  })
})
