import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { hasYoutubeAccessForOperation } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleGetMyChannelInfo } from '#src/tools/getMyChannelInfo/handleGetMyChannelInfo'
import { getMyChannelInfoOutputSchema } from '#src/tools/getMyChannelInfo/schema/structuredContentSchema'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleGetMyChannelInfoSuite } from '#test/cases/unit/tools/getMyChannelInfo/handleGetMyChannelInfo'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/requestYoutubeApi')

const cases = handleGetMyChannelInfoSuite.cases
const channelId = 'UCabcdefghijklmnopqrstuv'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const signal = new AbortController().signal
const request = vi.mocked(requestYoutubeApi)
const getClient = vi.fn<GetActiveChannelClient>()
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const active = success({ channelId, youtubeClient, confirmStillActive })
const owner = {
  id: channelId,
  snippet: { title: '散歩', description: '京都散歩' },
  localizations: { en: { title: 'Walks', description: 'Kyoto' } },
  statistics: { subscriberCount: '9000', hiddenSubscriberCount: true },
  contentDetails: { relatedPlaylists: { likes: 'LL', uploads: 'UUuploads' } },
  status: { longUploadsStatus: 'allowed', selfDeclaredMadeForKids: false },
}
const response = success({ items: [owner] })

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockImplementation((operation) =>
    Promise.resolve(
      hasYoutubeAccessForOperation(operation, 'readOnly')
        ? active
        : failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED),
    ),
  )
  request.mockResolvedValue(response)
  confirmStillActive.mockResolvedValue(success(undefined))
})

describe('handleGetMyChannelInfo', () => {
  it(caseTitle(cases.success), async () => {
    const result = await handleGetMyChannelInfo(
      { includeLocalizations: true, descriptionMaxChars: 2 },
      getClient,
      signal,
    )
    assert(result.ok)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'channels.list',
      authMethod: 'oauth',
      hasPageToken: false,
    })
    expect(confirmStillActive).toHaveBeenCalledExactlyOnceWith()
    expect(getClient).toHaveBeenCalledBefore(request)
    expect(request).toHaveBeenCalledBefore(confirmStillActive)
    expect(result.data).toMatchObject({
      channelId,
      title: '散歩',
      description: '京都',
      descriptionTruncated: true,
      localizations: { en: { title: 'Walks', description: 'Ky', descriptionTruncated: true } },
      statistics: { subscriberCount: '9000', hiddenSubscriberCount: true },
      relatedPlaylists: { uploads: 'UUuploads' },
      ownerOnly: {
        longUploadsStatus: 'allowed',
        selfDeclaredMadeForKids: false,
        likedVideosPlaylistId: 'LL',
      },
    })
    expect(getMyChannelInfoOutputSchema.parse(result.data)).toStrictEqual(result.data)
  })
  it.each(
    caseRows(cases.likes, {
      empty: { relatedPlaylists: { likes: '' } },
      missing: {},
      nullValue: { relatedPlaylists: { likes: null } },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValueOnce(success({ items: [{ ...owner, contentDetails: data }] }))
    const result = await handleGetMyChannelInfo({}, getClient, signal)
    assert(result.ok)
    expect(result.data.title).toBe('散歩')
    expect(result.data.ownerOnly.likedVideosPlaylistId).toBeNull()
    expect(result.data).not.toHaveProperty('localizations')
    expect(request).toHaveBeenCalledTimes(1)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
  it(caseTitle(cases.disconnected), async () => {
    const error = failure(EN.AUTH_CONNECTION_REQUIRED, { params: { loginCommand: 'auth login' } })
    getClient.mockResolvedValueOnce(error)
    expect(await handleGetMyChannelInfo({}, getClient, signal)).toBe(error)
    expect(error.error.code).toBe(3201)
    expect(request).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })
  it.each(
    caseRows(cases.failed, {
      zero: { response: success({ items: [] }), code: 3205 },
      multiple: { response: success({ items: [owner, owner] }), code: 3205 },
      other: {
        response: success({ items: [{ ...owner, id: 'UC0123456789012345678901' }] }),
        code: 3211,
      },
      transport: {
        response: failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10000 } }),
        code: 3001,
      },
      bad: {
        response: success({ items: [{ ...owner, status: { longUploadsStatus: 42 } }] }),
        code: 3006,
      },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValueOnce(data.response)
    const result = await handleGetMyChannelInfo({}, getClient, signal)
    expect(result).toMatchObject({ ok: false, error: { code: data.code } })
    expect(result).not.toHaveProperty('data')
    expect(request).toHaveBeenCalledTimes(1)
    expect(confirmStillActive).not.toHaveBeenCalled()
  })
  it.each(
    caseRows(cases.changed, {
      selection: failure(EN.AUTH_REGISTRATION_CHANGED),
      store: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data }) => {
    confirmStillActive.mockResolvedValueOnce(data)
    const result = await handleGetMyChannelInfo({}, getClient, signal)
    expect(result).toBe(data)
    expect(result).not.toHaveProperty('data')
    expect(request).toHaveBeenCalledBefore(confirmStillActive)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
  it.each(caseRows(cases.abort, { provider: 0, request: 1, confirm: 2 }))(
    '$name',
    async ({ data }) => {
      const controller = new AbortController()
      const reason = new Error('cancel')
      if (data === 0) {
        getClient.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(active)
        })
      } else if (data === 1) {
        request.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(response)
        })
      } else {
        confirmStillActive.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(success(undefined))
        })
      }
      await expect(handleGetMyChannelInfo({}, getClient, controller.signal)).rejects.toBe(reason)
      expect(request).toHaveBeenCalledTimes(data === 0 ? 0 : 1)
      expect(confirmStillActive).toHaveBeenCalledTimes(data === 2 ? 1 : 0)
    },
  )
})
