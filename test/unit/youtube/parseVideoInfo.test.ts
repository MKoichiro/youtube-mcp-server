import { describe, expect, it } from 'vitest'
import type { VideoInfo } from '../../../src/types/video.ts'
import { parseDuration } from '../../../src/youtube/parseDuration.ts'
import { parseThumbnails } from '../../../src/youtube/parseThumbnails.ts'
import { parseVideoInfo } from '../../../src/youtube/parseVideoInfo.ts'

const videoId = 'dQw4w9WgXcQ'

const createResponse = (item: Record<string, unknown> = {}) => ({
  items: [{ id: videoId, ...item }],
})

const expectedMinimalVideoInfo: VideoInfo = {
  videoId,
  title: null,
  channelId: null,
  channelTitle: null,
  description: null,
  publishedDate: null,
  durationSeconds: null,
  thumbnails: [],
  normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
}

const expectFailure = (data: unknown): void => {
  const result = parseVideoInfo(data)

  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.message).toMatch(/\S/)
  }
}

describe('parseVideoInfo', () => {
  it('converts a complete response into video information', () => {
    const data = createResponse({
      snippet: {
        title: 'Test video',
        channelId: 'UCabcdefghijklmnopqrstuv',
        channelTitle: 'Test channel',
        description: 'Test description',
        publishedAt: '2026-01-01T00:00:00Z',
        thumbnails: {
          default: { url: 'https://example.com/default.jpg', width: 120, height: 90 },
          high: { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        },
      },
      contentDetails: { duration: 'PT1H2M3S' },
    })

    const result = parseVideoInfo(data)

    expect(result).toEqual({
      ok: true,
      videoInfo: {
        videoId,
        title: 'Test video',
        channelId: 'UCabcdefghijklmnopqrstuv',
        channelTitle: 'Test channel',
        description: 'Test description',
        publishedDate: new Date('2026-01-01T00:00:00Z'),
        durationSeconds: 3723,
        thumbnails: [
          { url: 'https://example.com/default.jpg', width: 120, height: 90 },
          { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        ],
        normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
    })
  })

  it.each([
    { label: 'missing', item: {} },
    { label: 'undefined', item: { snippet: undefined, contentDetails: undefined } },
    { label: 'null', item: { snippet: null, contentDetails: null } },
    { label: 'empty objects', item: { snippet: {}, contentDetails: {} } },
  ])('returns minimal video information when optional objects are $label', ({ item }) => {
    const result = parseVideoInfo(createResponse(item))

    expect(result).toEqual({ ok: true, videoInfo: expectedMinimalVideoInfo })
  })

  it.each([
    { label: 'undefined', value: undefined },
    { label: 'null', value: null },
  ])('normalizes optional fields whose value is $label', ({ value }) => {
    const result = parseVideoInfo(
      createResponse({
        snippet: {
          title: value,
          channelId: value,
          channelTitle: value,
          description: value,
          publishedAt: value,
          thumbnails: value,
        },
        contentDetails: { duration: value },
      }),
    )

    expect(result).toEqual({ ok: true, videoInfo: expectedMinimalVideoInfo })
  })

  it('preserves empty text fields and a zero duration', () => {
    const result = parseVideoInfo(
      createResponse({
        snippet: { title: '', channelId: '', channelTitle: '', description: '' },
        contentDetails: { duration: 'PT0S' },
      }),
    )

    expect(result).toEqual({
      ok: true,
      videoInfo: {
        ...expectedMinimalVideoInfo,
        title: '',
        channelId: '',
        channelTitle: '',
        description: '',
        durationSeconds: 0,
      },
    })
  })

  it('accepts video IDs containing a hyphen and an underscore', () => {
    const result = parseVideoInfo(createResponse({ id: 'abc_def-GhI' }))

    expect(result).toEqual({
      ok: true,
      videoInfo: {
        ...expectedMinimalVideoInfo,
        videoId: 'abc_def-GhI',
        normalizedVideoUrl: 'https://www.youtube.com/watch?v=abc_def-GhI',
      },
    })
  })

  it.each([
    { label: 'undefined response', data: undefined },
    { label: 'null response', data: null },
    { label: 'array response', data: [] },
    { label: 'string response', data: 'invalid' },
    { label: 'number response', data: 123 },
    { label: 'boolean response', data: true },
    { label: 'missing items', data: {} },
    { label: 'null items', data: { items: null } },
    { label: 'non-array items', data: { items: {} } },
    { label: 'empty items', data: { items: [] } },
    { label: 'multiple items', data: { items: [{ id: videoId }, { id: videoId }] } },
    { label: 'null video item', data: { items: [null] } },
    { label: 'array video item', data: { items: [[]] } },
    { label: 'string video item', data: { items: ['invalid'] } },
    { label: 'missing video ID', data: { items: [{}] } },
  ])('returns a failure result for $label', ({ data }) => {
    expectFailure(data)
  })

  it.each([
    { label: 'undefined', value: undefined },
    { label: 'null', value: null },
    { label: 'a number', value: 123 },
    { label: 'an empty string', value: '' },
    { label: 'a short ID', value: 'abcdefghij' },
    { label: 'a long ID', value: 'abcdefghijkl' },
    { label: 'an invalid character', value: 'abcdefghij!' },
  ])('returns a failure result when the video ID is $label', ({ value }) => {
    expectFailure(createResponse({ id: value }))
  })

  describe.each(['snippet', 'contentDetails'])('%s', (field) => {
    it.each([
      { label: 'an array', value: [] },
      { label: 'a string', value: 'invalid' },
      { label: 'a number', value: 123 },
      { label: 'a boolean', value: true },
    ])('returns a failure result for $label', ({ value }) => {
      expectFailure(createResponse({ [field]: value }))
    })
  })

  describe.each(['title', 'channelId', 'channelTitle', 'description', 'publishedAt'])(
    'snippet.%s',
    (field) => {
      it.each([
        { label: 'a number', value: 123 },
        { label: 'a boolean', value: true },
        { label: 'an array', value: [] },
        { label: 'an object', value: {} },
      ])('returns a failure result for $label', ({ value }) => {
        expectFailure(createResponse({ snippet: { [field]: value } }))
      })
    },
  )

  it.each(['', 'not-a-date'])(
    'returns a failure result for an invalid publication date: %j',
    (publishedAt) => {
      expectFailure(createResponse({ snippet: { publishedAt } }))
    },
  )

  it.each([
    { label: 'a number', value: 123 },
    { label: 'a boolean', value: true },
    { label: 'an array', value: [] },
    { label: 'an object', value: {} },
  ])('returns a failure result when the duration is $label', ({ value }) => {
    expectFailure(createResponse({ contentDetails: { duration: value } }))
  })

  it.each(['', 'PT'])('propagates a duration parsing failure: %j', (duration) => {
    const durationResult = parseDuration(duration)
    const result = parseVideoInfo(createResponse({ contentDetails: { duration } }))

    expect(durationResult.ok).toBe(false)
    expect(result).toEqual(durationResult)
  })

  it('propagates a thumbnail parsing failure', () => {
    const thumbnails = { default: { url: '' } }
    const thumbnailsResult = parseThumbnails(thumbnails)
    const result = parseVideoInfo(createResponse({ snippet: { thumbnails } }))

    expect(thumbnailsResult.ok).toBe(false)
    expect(result).toEqual(thumbnailsResult)
  })
})
