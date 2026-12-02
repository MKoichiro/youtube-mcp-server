import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { handleCreatePlaylist } from '#src/tools/createPlaylist/handleCreatePlaylist'
import { createToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { createPlaylist } from '#src/youtubeDataApi/playlists/createPlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleCreatePlaylistSuite } from '#test/cases/unit/tools/createPlaylist/handleCreatePlaylist'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/playlists/createPlaylist')

const cases = handleCreatePlaylistSuite.cases
const getClient = vi.fn<GetActiveChannelClient>()
const create = vi.mocked(createPlaylist)
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const input = { title: '復習用', privacyStatus: 'private' } as const
const signal = new AbortController().signal
const created = { status: 'created', playlistId: 'PL_test-A' } as const
const rejection = new AppError(EN.PLAYLIST_CREATION_REJECTED, {
  params: { reason: 'title required' },
  cause: new Error('private diagnostic'),
})

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  create.mockResolvedValue(created)
})

describe('handleCreatePlaylist', () => {
  it(caseTitle(cases.created), async () => {
    const result = await handleCreatePlaylist(input, getClient, signal)

    expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(create).toHaveBeenCalledTimes(1)
    const [request, selected, requestSignal] = create.mock.calls[0]!
    expect(request).toStrictEqual(input)
    expect(selected).toBe(channel)
    expect(requestSignal).toBe(signal)
    expect(result).toStrictEqual(
      success({
        status: 'created',
        playlistId: 'PL_test-A',
        playlistUrl: 'https://www.youtube.com/playlist?list=PL_test-A',
        error: null,
      }),
    )
    expect(channel.confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorizationFailure), async () => {
    const denied = failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED, {
      cause: new Error('private diagnostic'),
    })
    getClient.mockResolvedValueOnce(denied)

    const result = await handleCreatePlaylist(input, getClient, signal)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(create).not.toHaveBeenCalled()
    expect(result).toStrictEqual({
      ok: false,
      error: denied.error,
      data: {
        status: 'notExecuted',
        playlistId: null,
        playlistUrl: null,
        error: { code: 3233, message: denied.error.message },
      },
    })
    assert(!result.ok)
    expect(result.error).toBe(denied.error)
  })

  it.each(
    caseRows(cases.unsuccessful, {
      notExecuted: { status: 'notExecuted', error: new AppError(EN.AUTH_REGISTRATION_CHANGED) },
      failed: { status: 'failed', error: rejection },
      unconfirmed: {
        status: 'unconfirmed',
        error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
          params: { target: 'your playlists' },
        }),
      },
    } as const),
  )('$name', async ({ data: outcome }) => {
    create.mockResolvedValueOnce(outcome)

    const result = await handleCreatePlaylist(input, getClient, signal)
    expect(result).toStrictEqual({
      ok: false,
      error: outcome.error,
      data: {
        status: outcome.status,
        playlistId: null,
        playlistUrl: null,
        error: { code: outcome.error.code, message: outcome.error.message },
      },
    })
    assert(!result.ok)
    expect(result.error).toBe(outcome.error)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.runnerRejection), async () => {
    create.mockResolvedValueOnce({ status: 'failed', error: rejection })
    const { runTool } = createToolRunner()
    const response = await runTool('create-playlist', signal, (requestSignal) =>
      handleCreatePlaylist(input, getClient, requestSignal),
    )

    const body = {
      status: 'failed',
      playlistId: null,
      playlistUrl: null,
      error: { code: 3303, message: rejection.message },
    }
    expect(response).toStrictEqual({
      isError: true,
      structuredContent: body,
      content: [{ type: 'text', text: JSON.stringify(body) }],
    })
    expect(create).toHaveBeenCalledOnce()
    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      error: rejection,
    })
    expect(vi.mocked(logger.info).mock.calls[0]?.[1]?.error).toBe(rejection)
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preCancelled), async () => {
    const reason = new Error('Cancelled before authorization')
    await expect(handleCreatePlaylist(input, getClient, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelledDuringAuthorization), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during authorization')
    getClient.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(success(channel))
    })
    await expect(handleCreatePlaylist(input, getClient, controller.signal)).rejects.toBe(reason)
    expect(create).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelledDuringCreation), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during creation')
    create.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(created)
    })
    await expect(handleCreatePlaylist(input, getClient, controller.signal)).rejects.toBe(reason)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.unexpected, {
      authorization: { operation: getClient, creates: 0 },
      creation: { operation: create, creates: 1 },
    }),
  )('$name', async ({ data: { operation, creates } }) => {
    const error = new TypeError('Unexpected dependency failure')
    operation.mockRejectedValueOnce(error)
    await expect(handleCreatePlaylist(input, getClient, signal)).rejects.toBe(error)
    expect(create).toHaveBeenCalledTimes(creates)
  })
})
