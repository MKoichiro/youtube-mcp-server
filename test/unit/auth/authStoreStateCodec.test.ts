import { describe, expect, it, vi } from 'vitest'

import type { AuthStoreState } from '#src/auth/authStoreState'
import { decodeAuthStoreState, encodeAuthStoreState } from '#src/auth/authStoreStateCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { authStoreStateCodecSuite } from '#test/cases/unit/auth/authStoreStateCodec'

const cases = authStoreStateCodecSuite.cases
const empty = {
  version: 1,
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  status: 'ready',
  channels: [],
  activeChannelId: null,
} satisfies AuthStoreState

const channel = {
  channelId: 'channel-1',
  displayName: '個人用 "動画"\n一覧',
  refreshToken: 'example-token',
}
const selected = {
  ...empty,
  channels: [channel],
  activeChannelId: channel.channelId,
} satisfies AuthStoreState
const revoking = {
  version: empty.version,
  clientConfig: empty.clientConfig,
  status: 'revoking',
  activeChannelId: null,
  pendingRefreshTokens: [channel.refreshToken, 'another-token'],
} satisfies AuthStoreState

describe('authStoreStateCodec', () => {
  it.each(caseRows(cases.roundTrip, { empty, selected, revoking }))('$name', ({ data }) => {
    const encoded = encodeAuthStoreState(data)
    if (!encoded.ok) {
      throw new Error('Expected a valid encoded state')
    }
    const persisted: unknown = JSON.parse(encoded.data)
    expect(persisted).toStrictEqual(data)
    expect(decodeAuthStoreState(encoded.data)).toStrictEqual({ ok: true, data })
  })

  it(caseTitle(cases.validatedFields), () => {
    const input = { ...empty, clientConfig: { ...empty.clientConfig, extra: 'extra-value' } }
    const encoded = encodeAuthStoreState(input)
    if (!encoded.ok) {
      throw new Error('Expected the validated state to be encoded')
    }
    const persisted: unknown = JSON.parse(encoded.data)
    expect(persisted).toStrictEqual(empty)
    expect(decodeAuthStoreState(JSON.stringify(input))).toStrictEqual({ ok: true, data: empty })
  })

  it.each(
    caseRows(cases.inconsistentState, {
      unregisteredSelection: { ...selected, activeChannelId: 'unknown-channel' },
      exhaustedRevocation: { ...revoking, pendingRefreshTokens: [] },
    }),
  )('$name', ({ data }) => {
    expect(encodeAuthStoreState(data)).toStrictEqual({ ok: false, error: 'invalid-state' })
    expect(decodeAuthStoreState(JSON.stringify(data))).toStrictEqual({
      ok: false,
      error: 'invalid-state',
    })
  })

  it.each(
    caseRows(cases.malformedJson, {
      emptyText: '',
      truncated: '{"clientSecret":"example-secret',
    }),
  )('$name', ({ data }) => {
    expect(decodeAuthStoreState(data)).toStrictEqual({ ok: false, error: 'invalid-json' })
  })

  it.each(
    caseRows(cases.invalidDocument, {
      null: null,
      missingConfig: { version: 1, status: 'ready', channels: [], activeChannelId: null },
      unexpectedField: { ...empty, [empty.clientConfig.clientSecret]: channel.refreshToken },
    }),
  )('$name', ({ data }) => {
    expect(decodeAuthStoreState(JSON.stringify(data))).toStrictEqual({
      ok: false,
      error: 'invalid-state',
    })
  })

  it(caseTitle(cases.unexpectedException), () => {
    const cause = new TypeError('unexpected parser failure')
    using parseJson = vi.spyOn(JSON, 'parse')
    parseJson.mockImplementationOnce(() => {
      throw cause
    })
    let thrown: unknown
    try {
      decodeAuthStoreState('{}')
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBe(cause)
  })
})
