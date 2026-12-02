import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { handleAddVideosToPlaylist } from '#src/tools/addVideosToPlaylist/handleAddVideosToPlaylist'
import { createToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { addVideoToPlaylist } from '#src/youtubeDataApi/playlists/addVideoToPlaylist'
import { confirmPlaylistWriteTarget } from '#src/youtubeDataApi/playlists/confirmPlaylistWriteTarget'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleAddVideosToPlaylistSuite } from '#test/cases/unit/tools/addVideosToPlaylist/handleAddVideosToPlaylist'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/playlists/confirmPlaylistWriteTarget')
vi.mock('#src/youtubeDataApi/playlists/addVideoToPlaylist')

const cases = handleAddVideosToPlaylistSuite.cases
const getClient = vi.fn<GetActiveChannelClient>()
const confirm = vi.mocked(confirmPlaylistWriteTarget)
const add = vi.mocked(addVideoToPlaylist)
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const signal = new AbortController().signal
const playlistId = 'PL_example'
const playlistUrl = 'https://www.youtube.com/playlist?list=PL_example'
const videoId = '01234567890'
const otherId = 'abcdefghijk'
const videoUrl = `https://youtu.be/${videoId}`
const input = { playlist: playlistId, videos: [videoId, otherId] }
const inserted = { status: 'added', playlistItemId: 'item-A' } as const
const privateCause = new Error('private diagnostic')
const videoError = new AppError(EN.PLAYLIST_VIDEO_REJECTED, {
  params: { reason: 'video not found' },
  cause: privateCause,
})
const rejected = {
  status: 'failed',
  scope: 'operation',
  error: new AppError(EN.PLAYLIST_TARGET_UNAVAILABLE, { cause: privateCause }),
} as const
const unconfirmed = {
  status: 'unconfirmed',
  scope: 'operation',
  error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
    params: { target: 'the target playlist' },
    cause: privateCause,
  }),
} as const
const unsent = {
  status: 'notExecuted',
  scope: 'operation',
  error: new AppError(EN.AUTH_REGISTRATION_CHANGED, { cause: privateCause }),
} as const

/**
 * Builds the expected result for an input that was never sent.
 *
 * @param input - Original video reference.
 * @returns A notExecuted item with the reference and null item ID and error.
 */
const pendingItem = (input: string) => ({
  input,
  status: 'notExecuted',
  playlistItemId: null,
  error: null,
})

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(undefined))
  add.mockResolvedValue(inserted)
})

describe('handleAddVideosToPlaylist', () => {
  it.each(caseRows(cases.ordered, { owned: playlistId, liked: 'LLexample' }))(
    '$name',
    async ({ data: destination }) => {
      const url = `https://www.youtube.com/playlist?list=${destination}`
      const videos = [videoId, otherId, videoUrl]
      let busy = false
      let count = 0
      add.mockImplementation(async () => {
        expect(busy).toBe(false)
        busy = true
        await Promise.resolve()
        busy = false
        return { status: 'added', playlistItemId: `item-${++count}` }
      })

      const result = await handleAddVideosToPlaylist(
        { playlist: url + '&si=share', videos },
        getClient,
        signal,
      )

      expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
      expect(confirm).toHaveBeenCalledExactlyOnceWith(destination, channel, signal)
      expect(confirm.mock.invocationCallOrder[0]!).toBeLessThan(add.mock.invocationCallOrder[0]!)
      expect(add.mock.calls.map(([request]) => request)).toStrictEqual(
        [videoId, otherId, videoId].map((videoId) => ({ playlistId: destination, videoId })),
      )
      for (const [, selected, requestSignal] of add.mock.calls) {
        expect(selected).toBe(channel)
        expect(requestSignal).toBe(signal)
      }
      expect(channel.confirmStillActive).not.toHaveBeenCalled()
      expect(result).toStrictEqual(
        success({
          playlistId: destination,
          playlistUrl: url,
          items: videos.map((input, index) => ({
            input,
            status: 'added',
            playlistItemId: `item-${index + 1}`,
            error: null,
          })),
          stopReason: null,
        }),
      )
    },
  )

  it(caseTitle(cases.invalidDestination), async () => {
    const result = await handleAddVideosToPlaylist(
      { ...input, playlist: 'not a playlist' },
      getClient,
      signal,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 2007 } })
    expect(Object.hasOwn(result, 'data')).toBe(false)
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(add).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.preparationFailure, {
      authorization: {
        dependency: getClient,
        failure: failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED, { cause: privateCause }),
        checks: 0,
      },
      target: {
        dependency: confirm,
        failure: failure(EN.PLAYLIST_TARGET_UNAVAILABLE, { cause: privateCause }),
        checks: 1,
      },
    }),
  )('$name', async ({ data }) => {
    data.dependency.mockResolvedValueOnce(data.failure)
    const videos = ['', videoId]
    const result = await handleAddVideosToPlaylist(
      { playlist: playlistUrl, videos },
      getClient,
      signal,
    )

    expect(result).toStrictEqual({
      ok: false,
      error: data.failure.error,
      data: {
        playlistId,
        playlistUrl,
        items: videos.map(pendingItem),
        stopReason: { code: data.failure.error.code, message: data.failure.error.message },
      },
    })
    assert(!result.ok)
    expect(result.error).toBe(data.failure.error)
    expect(result.error.cause).toBe(privateCause)
    expect(getClient).toHaveBeenCalledTimes(1)
    expect(confirm).toHaveBeenCalledTimes(data.checks)
    expect(add).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.videoFailures), async () => {
    const bad = ' invalid '
    const invalidError = new AppError(EN.INPUT_INVALID_VIDEO)
    add.mockResolvedValueOnce({ status: 'failed', scope: 'video', error: videoError })
    const result = await handleAddVideosToPlaylist(
      { playlist: playlistId, videos: [bad, videoUrl, otherId] },
      getClient,
      signal,
    )

    expect(add.mock.calls.map(([request]) => request.videoId)).toStrictEqual([videoId, otherId])
    expect(result).toStrictEqual(
      success({
        playlistId,
        playlistUrl,
        items: [
          {
            input: bad,
            status: 'failed',
            playlistItemId: null,
            error: { code: 2001, message: invalidError.message },
          },
          {
            input: videoUrl,
            status: 'failed',
            playlistItemId: null,
            error: { code: 3301, message: videoError.message },
          },
          { input: otherId, ...inserted, error: null },
        ],
        stopReason: null,
      }),
    )
  })

  it(caseTitle(cases.allFailed), async () => {
    const result = await handleAddVideosToPlaylist(
      { playlist: playlistId, videos: ['', ''] },
      getClient,
      signal,
    )
    const error = { code: 2001, message: new AppError(EN.INPUT_INVALID_VIDEO).message }
    const item = { input: '', status: 'failed', playlistItemId: null, error }
    expect(result).toStrictEqual(
      success({ playlistId, playlistUrl, items: [item, item], stopReason: null }),
    )
    expect(add).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.stopped, {
      rejected: { outcome: rejected, remaining: ['', videoId] },
      rejectedLast: { outcome: rejected, remaining: [] },
      unconfirmed: { outcome: unconfirmed, remaining: ['', videoId] },
      unconfirmedLast: { outcome: unconfirmed, remaining: [] },
      unsent: { outcome: unsent, remaining: ['', videoId] },
      unsentLast: { outcome: unsent, remaining: [] },
    }),
  )('$name', async ({ data: { outcome, remaining } }) => {
    add.mockResolvedValueOnce(inserted).mockResolvedValueOnce(outcome)
    const result = await handleAddVideosToPlaylist(
      { playlist: playlistId, videos: [videoId, otherId, ...remaining] },
      getClient,
      signal,
    )

    const stopReason = { code: outcome.error.code, message: outcome.error.message }
    expect(result).toStrictEqual({
      ok: false,
      error: outcome.error,
      data: {
        playlistId,
        playlistUrl,
        items: [
          { input: videoId, ...inserted, error: null },
          {
            input: otherId,
            status: outcome.status,
            playlistItemId: null,
            error: outcome.status === 'notExecuted' ? null : stopReason,
          },
          ...remaining.map(pendingItem),
        ],
        stopReason,
      },
    })
    assert(!result.ok)
    expect(result.error).toBe(outcome.error)
    expect(result.error.cause).toBe(privateCause)
    expect(add.mock.calls.map(([request]) => request.videoId)).toStrictEqual([videoId, otherId])
  })

  it(caseTitle(cases.runnerAllVideoFailures), async () => {
    add.mockResolvedValue({ status: 'failed', scope: 'video', error: videoError })
    const { runTool } = createToolRunner()
    const response = await runTool('add-videos-to-playlist', signal, (requestSignal) =>
      handleAddVideosToPlaylist(input, getClient, requestSignal),
    )

    const body = {
      playlistId,
      playlistUrl,
      items: input.videos.map((reference) => ({
        input: reference,
        status: 'failed',
        playlistItemId: null,
        error: { code: 3301, message: videoError.message },
      })),
      stopReason: null,
    }
    expect(response).toStrictEqual({
      isError: false,
      structuredContent: body,
      content: [{ type: 'text', text: JSON.stringify(body) }],
    })
    expect(add.mock.calls.map(([request]) => request.videoId)).toStrictEqual([videoId, otherId])
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.runnerFinalStop), async () => {
    add.mockResolvedValueOnce(inserted).mockResolvedValueOnce(unconfirmed)
    const { runTool } = createToolRunner()
    const response = await runTool('add-videos-to-playlist', signal, (requestSignal) =>
      handleAddVideosToPlaylist(input, getClient, requestSignal),
    )

    const stopReason = { code: 3304, message: unconfirmed.error.message }
    const body = {
      playlistId,
      playlistUrl,
      items: [
        { input: videoId, status: 'added', playlistItemId: 'item-A', error: null },
        { input: otherId, status: 'unconfirmed', playlistItemId: null, error: stopReason },
      ],
      stopReason,
    }
    expect(response).toStrictEqual({
      isError: true,
      structuredContent: body,
      content: [{ type: 'text', text: JSON.stringify(body) }],
    })
    expect(add.mock.calls.map(([request]) => request.videoId)).toStrictEqual([videoId, otherId])
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      error: unconfirmed.error,
    })
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error).toBe(unconfirmed.error)
    expect(logger.info).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.runnerInvalidDestination), async () => {
    const invalid = { ...input, playlist: 'not a playlist' }
    const { runTool } = createToolRunner()
    const response = await runTool('add-videos-to-playlist', signal, (requestSignal) =>
      handleAddVideosToPlaylist(invalid, getClient, requestSignal),
    )

    const { message } = new AppError(EN.INPUT_INVALID_PLAYLIST)
    expect(response).toStrictEqual({
      isError: true,
      content: [{ type: 'text', text: `${message} [2007]` }],
    })
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(add).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      before: { stage: 'before', gets: 0, checks: 0, attempts: 0 },
      authorization: { stage: 'authorization', gets: 1, checks: 0, attempts: 0 },
      target: { stage: 'target', gets: 1, checks: 1, attempts: 0 },
      insert: { stage: 'insert', gets: 1, checks: 1, attempts: 1 },
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    if (data.stage === 'before') {
      controller.abort(reason)
    } else if (data.stage === 'authorization') {
      getClient.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve(success(channel))
      })
    } else if (data.stage === 'target') {
      confirm.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve(success(undefined))
      })
    } else {
      add.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve(inserted)
      })
    }

    await expect(handleAddVideosToPlaylist(input, getClient, controller.signal)).rejects.toBe(
      reason,
    )
    expect(getClient).toHaveBeenCalledTimes(data.gets)
    expect(confirm).toHaveBeenCalledTimes(data.checks)
    expect(add).toHaveBeenCalledTimes(data.attempts)
  })

  it.each(
    caseRows(cases.unexpected, {
      authorization: { dependency: getClient, checks: 0, attempts: 0 },
      target: { dependency: confirm, checks: 1, attempts: 0 },
      insert: { dependency: add, checks: 1, attempts: 1 },
    }),
  )('$name', async ({ data }) => {
    const error = new Error('Unexpected dependency failure')
    data.dependency.mockRejectedValueOnce(error)

    await expect(handleAddVideosToPlaylist(input, getClient, signal)).rejects.toBe(error)
    expect(confirm).toHaveBeenCalledTimes(data.checks)
    expect(add).toHaveBeenCalledTimes(data.attempts)
  })
})
