import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import type { AuthStoreState } from '#src/auth/authStoreState'
import { readDesktopClientFile } from '#src/auth/readDesktopClientFile'
import { resolveLoginClientConfig } from '#src/auth/resolveLoginClientConfig'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveLoginClientConfigSuite } from '#test/cases/unit/auth/resolveLoginClientConfig'

vi.mock('#src/auth/readDesktopClientFile', () => ({ readDesktopClientFile: vi.fn() }))

const cases = resolveLoginClientConfigSuite.cases
const filePath = 'example/client.json'
const clientConfig = { clientId: 'stored-id', clientSecret: 'stored-secret' }
const configured = {
  version: 1,
  status: 'ready',
  clientConfig,
  activeChannelId: null,
  channels: [],
} satisfies AuthStoreState
const channel = { channelId: 'channel-a', displayName: null, refreshToken: 'example-token' }
const registered = {
  ...configured,
  channels: [channel],
  activeChannelId: channel.channelId,
} satisfies AuthStoreState
const revoking = {
  version: 1,
  status: 'revoking',
  clientConfig,
  activeChannelId: null,
  pendingRefreshTokens: [channel.refreshToken],
} satisfies AuthStoreState

describe('resolveLoginClientConfig', () => {
  beforeEach(() => {
    vi.mocked(readDesktopClientFile).mockReset()
  })

  it(caseTitle(cases.missingFileOption), async () => {
    expect(await resolveLoginClientConfig(null)).toStrictEqual(failure('client-file-required'))
    expect(readDesktopClientFile).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.fileResult, {
      valid: success({ clientId: 'file-id', clientSecret: 'file-secret' }),
      unreadable: failure('client-file-unreadable' as const),
      invalidJson: failure('invalid-client-json' as const),
      invalidConfig: failure('invalid-client-config' as const),
    }),
  )('$name', async ({ data: result }) => {
    vi.mocked(readDesktopClientFile).mockResolvedValue(result)
    expect(await resolveLoginClientConfig(null, filePath)).toStrictEqual(result)
    expect(readDesktopClientFile).toHaveBeenCalledExactlyOnceWith(filePath)
  })

  it.each(caseRows(cases.savedConfig, { configured, registered }))('$name', async ({ data }) => {
    expect(await resolveLoginClientConfig(data)).toStrictEqual(success(clientConfig))
    expect(readDesktopClientFile).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.unexpectedFile, { configured, registered }))('$name', async ({ data }) => {
    expect(await resolveLoginClientConfig(data, filePath)).toStrictEqual(
      failure('client-file-unexpected'),
    )
    expect(readDesktopClientFile).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.revoking, { omitted: undefined, supplied: filePath }))(
    '$name',
    async ({ data: path }) => {
      expect(await resolveLoginClientConfig(revoking, path)).toStrictEqual(
        failure('revocation-in-progress'),
      )
      expect(readDesktopClientFile).not.toHaveBeenCalled()
    },
  )
})
