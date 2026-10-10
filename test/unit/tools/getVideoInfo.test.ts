import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getVideoInfo } from '../../../src/tools/getVideoInfo.ts'
import type { VideoInfo } from '../../../src/types/video.ts'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'
import { fetchVideoInfo } from '../../../src/youtube/fetchVideoInfo.ts'
import { parseVideoInfo } from '../../../src/youtube/parseVideoInfo.ts'

vi.mock('../../../src/youtube/normalizeVideoId.ts')
vi.mock('../../../src/youtube/fetchVideoInfo.ts')
vi.mock('../../../src/youtube/parseVideoInfo.ts')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideoInfoMock = vi.mocked(fetchVideoInfo)
const parseVideoInfoMock = vi.mocked(parseVideoInfo)

const video = 'https://youtu.be/dQw4w9WgXcQ?t=90'
const videoId = 'dQw4w9WgXcQ'
const dummyApiKey = 'AIzaSy7kN2pQ9vT4mR6xDummy3TesT4aPI9key0'
const description = 'A'.repeat(600)
const responseData = { items: [{ id: videoId }] }

let videoInfo: VideoInfo

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})

  videoInfo = {
    videoId,
    title: 'Test video',
    channelId: 'test-channel-id',
    channelTitle: 'Test channel',
    description,
    publishedDate: new Date('2026-01-02T03:04:05.000Z'),
    durationSeconds: 3723,
    thumbnails: [
      { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
    ],
    normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  }

  normalizeVideoIdMock.mockReturnValue({ ok: true, videoId })
  fetchVideoInfoMock.mockResolvedValue({ ok: true, data: responseData })
  parseVideoInfoMock.mockReturnValue({ ok: true, videoInfo })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const expectFailure = (result: CallToolResult, message: string): void => {
  expect(result).toEqual({
    isError: true,
    content: [{ type: 'text', text: message }],
  })
  expect(console.error).toHaveBeenCalledTimes(1)
  expect(console.error).toHaveBeenCalledWith(message)
}

describe('getVideoInfo', () => {
  it('returns matching structured and text output with an ISO date', async () => {
    const expectedOutput = {
      videoId,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description,
      publishedDate: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
      ],
      normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    }

    const result = await getVideoInfo(video, dummyApiKey)

    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })

    expect(normalizeVideoIdMock).toHaveBeenCalledTimes(1)
    expect(normalizeVideoIdMock).toHaveBeenCalledWith(video)
    expect(fetchVideoInfoMock).toHaveBeenCalledTimes(1)
    expect(fetchVideoInfoMock).toHaveBeenCalledWith(videoId, dummyApiKey)
    expect(parseVideoInfoMock).toHaveBeenCalledTimes(1)
    expect(parseVideoInfoMock).toHaveBeenCalledWith(responseData)
    expect(console.error).not.toHaveBeenCalled()

    // 出力のための変換で，元の動画情報を書き換えていないことを確認する．
    expect(videoInfo.publishedDate).toEqual(new Date('2026-01-02T03:04:05.000Z'))
  })

  it('preserves a null publication date', async () => {
    parseVideoInfoMock.mockReturnValue({
      ok: true,
      videoInfo: { ...videoInfo, publishedDate: null },
    })
    const expectedOutput = { ...videoInfo, publishedDate: null }

    const result = await getVideoInfo(video, dummyApiKey)

    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('returns an error without fetching or parsing when normalization fails', async () => {
    const message = 'Input error: Invalid video URL or ID.'
    normalizeVideoIdMock.mockReturnValue({ ok: false, message })

    const result = await getVideoInfo(video, dummyApiKey)

    expectFailure(result, message)
    expect(fetchVideoInfoMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  it('returns an error without parsing when fetching fails', async () => {
    const message = 'Failed to fetch: The request could not be completed.'
    fetchVideoInfoMock.mockResolvedValue({ ok: false, message })

    const result = await getVideoInfo(video, dummyApiKey)

    expectFailure(result, message)
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  it('returns an error when parsing fails', async () => {
    const message = 'Invalid format: Expected an items array.'
    parseVideoInfoMock.mockReturnValue({ ok: false, message })

    const result = await getVideoInfo(video, dummyApiKey)

    expectFailure(result, message)
  })

  it('hides unexpected errors thrown during normalization', async () => {
    normalizeVideoIdMock.mockImplementation(() => {
      throw new Error(`Private error with API key: ${dummyApiKey}`)
    })

    const result = await getVideoInfo(video, dummyApiKey)

    expectFailure(
      result,
      'Unexpected error: Failed to retrieve video information. (function: getVideoInfo code: XXX)',
    )
    expect(fetchVideoInfoMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  it('hides unexpected rejections during fetching', async () => {
    fetchVideoInfoMock.mockRejectedValue(new Error(`Private error with API key: ${dummyApiKey}`))

    const result = await getVideoInfo(video, dummyApiKey)

    expectFailure(
      result,
      'Unexpected error: Failed to retrieve video information. (function: getVideoInfo code: XXX)',
    )
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })
})
