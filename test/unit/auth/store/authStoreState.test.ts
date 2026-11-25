import { describe, expect, it } from 'vitest'

import { authStoreStateSchema } from '#src/auth/store/authStoreState'
import { caseRows } from '#test/cases/helpers'
import { authStoreStateSuite } from '#test/cases/unit/auth/store/authStoreState'

const cases = authStoreStateSuite.cases
const base = {
  version: 1,
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
}
const first = { channelId: 'channel-1', displayName: 'Personal', refreshToken: 'example-token-1' }
const second = { channelId: 'channel-2', displayName: null, refreshToken: 'example-token-2' }
const empty = { ...base, status: 'ready', channels: [], activeChannelId: null }
const ready = { ...empty, channels: [first, second], activeChannelId: first.channelId }
const revoking = {
  ...base,
  status: 'revoking',
  activeChannelId: null,
  pendingRefreshTokens: [first.refreshToken, second.refreshToken],
}

describe('authStoreStateSchema', () => {
  it.each(
    caseRows(cases.validState, {
      empty,
      firstSelected: ready,
      sameName: {
        ...ready,
        channels: [first, { ...second, displayName: first.displayName }],
        activeChannelId: second.channelId,
      },
      unnamedSelected: { ...ready, activeChannelId: second.channelId },
      revoking,
      lastToken: { ...revoking, pendingRefreshTokens: [second.refreshToken] },
    }),
  )('$name', ({ data }) => {
    const restored: unknown = JSON.parse(JSON.stringify(data))
    expect(authStoreStateSchema.parse(restored)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidSelection, {
      unregistered: { ...ready, activeChannelId: 'channel-3' },
      noRegistrations: { ...empty, activeChannelId: first.channelId },
      noSelection: { ...ready, activeChannelId: null },
      duplicateId: { ...ready, channels: [first, { ...second, channelId: first.channelId }] },
    }),
  )('$name', ({ data }) => {
    expect(authStoreStateSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidRegistration, {
      missingName: { channelId: first.channelId, refreshToken: first.refreshToken },
      blankName: { ...first, displayName: '  ' },
      missingToken: { channelId: first.channelId, displayName: first.displayName },
      emptyToken: { ...first, refreshToken: '' },
      tokenWithWhitespace: { ...first, refreshToken: 'example token' },
      idWithWhitespace: { ...first, channelId: 'channel 1' },
      unknownField: { ...first, accessToken: 'short-lived-token' },
    }),
  )('$name', ({ data }) => {
    const state = { ...ready, channels: [second, data], activeChannelId: second.channelId }
    expect(authStoreStateSchema.safeParse(state).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidState, {
      unknownVersion: { ...ready, version: 2 },
      unknownStatus: { ...ready, status: 'unexpected' },
      clientConfig: { ...ready, clientConfig: { clientId: 'example-id' } },
      missingSelection: { ...base, status: 'ready', channels: [] },
      readyWithPending: { ...ready, pendingRefreshTokens: [] },
      revokingWithChannels: { ...revoking, channels: [first] },
      revokingWithSelection: { ...revoking, activeChannelId: first.channelId },
      missingPending: { ...base, status: 'revoking', activeChannelId: null },
      noPendingTokens: { ...revoking, pendingRefreshTokens: [] },
      invalidPendingToken: { ...revoking, pendingRefreshTokens: [first.refreshToken, ''] },
      unknownField: { ...ready, extra: true },
    }),
  )('$name', ({ data }) => {
    expect(authStoreStateSchema.safeParse(data).success).toBe(false)
  })
})
