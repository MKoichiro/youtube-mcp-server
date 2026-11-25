import { describe, expect, it } from 'vitest'

import { buildChannelChoices } from '#src/auth/channelSelection/buildChannelChoices'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { buildChannelChoicesSuite } from '#test/cases/unit/auth/channelSelection/buildChannelChoices'

const cases = buildChannelChoicesSuite.cases
const clientConfig = { clientId: 'example-id', clientSecret: 'example-secret' }

describe('buildChannelChoices', () => {
  it.each(caseRows(cases.choices, { sameName: 'channel-b', missingName: 'channel-a' }))(
    '$name',
    ({ data: activeChannelId }) => {
      const state: AuthStoreState = {
        version: 1,
        status: 'ready',
        clientConfig,
        channels: [
          { channelId: 'channel-c', displayName: 'Shared', refreshToken: 'token-c' },
          { channelId: 'channel-a', displayName: null, refreshToken: 'token-a' },
          { channelId: 'channel-b', displayName: 'Shared', refreshToken: 'token-b' },
        ],
        activeChannelId,
      }
      const before = structuredClone(state)

      expect(buildChannelChoices(state)).toStrictEqual([
        { channelId: 'channel-c', displayName: 'Shared', isActive: false },
        { channelId: 'channel-a', displayName: null, isActive: activeChannelId === 'channel-a' },
        {
          channelId: 'channel-b',
          displayName: 'Shared',
          isActive: activeChannelId === 'channel-b',
        },
      ])
      expect(state).toStrictEqual(before)
    },
  )

  it(caseTitle(cases.empty), () => {
    expect(
      buildChannelChoices({
        version: 1,
        status: 'ready',
        clientConfig,
        channels: [],
        activeChannelId: null,
      }),
    ).toStrictEqual([])
  })
})
