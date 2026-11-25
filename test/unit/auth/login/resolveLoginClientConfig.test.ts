import { beforeEach, describe, expect, it, vi } from 'vitest'

import { readDesktopClientFile } from '#src/auth/clientConfig/readDesktopClientFile'
import { resolveLoginClientConfig } from '#src/auth/login/resolveLoginClientConfig'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveLoginClientConfigSuite } from '#test/cases/unit/auth/login/resolveLoginClientConfig'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/auth/clientConfig/readDesktopClientFile', () => ({ readDesktopClientFile: vi.fn() }))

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
    const error = expectFailureResult(await resolveLoginClientConfig(null))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.AUTH_CLIENT_FILE_REQUIRED)
    expect(error.code).toBe(3212)
    expect(error.params).toStrictEqual({})
    expect(error).not.toHaveProperty('cause')
    expect(readDesktopClientFile).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.fileResult, {
      valid: success({ clientId: 'file-id', clientSecret: 'file-secret' }),
      unreadable: failure(EN.AUTH_CLIENT_FILE_UNREADABLE),
      invalidJson: failure(EN.AUTH_CLIENT_FILE_INVALID, {
        params: { reason: 'invalid-client-json' },
      }),
      invalidConfig: failure(EN.AUTH_CLIENT_FILE_INVALID, {
        params: { reason: 'invalid-client-config' },
      }),
    }),
  )('$name', async ({ data: result }) => {
    vi.mocked(readDesktopClientFile).mockResolvedValue(result)
    expect(await resolveLoginClientConfig(null, filePath)).toBe(result)
    expect(readDesktopClientFile).toHaveBeenCalledExactlyOnceWith(filePath)
  })

  it.each(caseRows(cases.savedConfig, { configured, registered }))('$name', async ({ data }) => {
    expect(await resolveLoginClientConfig(data)).toStrictEqual(success(clientConfig))
    expect(readDesktopClientFile).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.unexpectedFile, { configured, registered }))('$name', async ({ data }) => {
    const error = expectFailureResult(await resolveLoginClientConfig(data, filePath))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.AUTH_CLIENT_FILE_UNEXPECTED)
    expect(error.code).toBe(3213)
    expect(error.params).toStrictEqual({})
    expect(error).not.toHaveProperty('cause')
    expect(readDesktopClientFile).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.revoking, { omitted: undefined, supplied: filePath }))(
    '$name',
    async ({ data: path }) => {
      const error = expectFailureResult(await resolveLoginClientConfig(revoking, path))
      expect(error).toBeInstanceOf(AppError)
      expect(error.name).toBe(EN.AUTH_REVOCATION_IN_PROGRESS)
      expect(error.code).toBe(3209)
      expect(error.params).toStrictEqual({})
      expect(error).not.toHaveProperty('cause')
      expect(readDesktopClientFile).not.toHaveBeenCalled()
    },
  )
})
