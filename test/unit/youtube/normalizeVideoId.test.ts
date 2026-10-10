import { describe, expect, it } from 'vitest'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'

const videoId = 'dQw4w9WgXcQ'

const expectFailure = (video: string): void => {
  const result = normalizeVideoId(video)

  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.message).toMatch(/\S/)
  }
}

describe('normalizeVideoId', () => {
  // success cases
  it('returns the video ID for a valid video ID input', () => {
    const result = normalizeVideoId(videoId)

    expect(result).toEqual({ ok: true, videoId })
  })

  it.each(['abc-defGhIJ', 'abc_defGhIJ', 'abc_def-GhI'])(
    'accepts video IDs containing "-" and "_": %s',
    (video) => {
      const result = normalizeVideoId(video)

      expect(result).toEqual({ ok: true, videoId: video })
    },
  )

  it.each(['youtube.com', 'www.youtube.com'])(
    'returns the video ID for a watch URL on %s',
    (hostname) => {
      const result = normalizeVideoId(`https://${hostname}/watch?v=${videoId}`)

      expect(result).toEqual({ ok: true, videoId })
    },
  )

  it.each(['youtu.be', 'www.youtu.be'])(
    'returns the video ID for a shortened URL on %s',
    (hostname) => {
      const result = normalizeVideoId(`https://${hostname}/${videoId}`)

      expect(result).toEqual({ ok: true, videoId })
    },
  )

  it.each(['http', 'https'])('accepts the %s protocol', (protocol) => {
    const result = normalizeVideoId(`${protocol}://youtube.com/watch?v=${videoId}`)

    expect(result).toEqual({ ok: true, videoId })
  })

  it.each([
    `https://youtube.com/watch?v=${videoId}&t=90`,
    `https://youtube.com/watch?t=90&v=${videoId}`,
    `https://youtu.be/${videoId}?t=90`,
  ])('ignores additional query parameters: %s', (video) => {
    const result = normalizeVideoId(video)

    expect(result).toEqual({ ok: true, videoId })
  })

  it.each([`https://youtube.com/watch?v=${videoId}#t=90`, `https://youtu.be/${videoId}#t=90`])(
    'ignores URL fragments: %s',
    (video) => {
      const result = normalizeVideoId(video)

      expect(result).toEqual({ ok: true, videoId })
    },
  )

  // failure cases
  it('returns a failure result for an empty input', () => {
    expectFailure('')
  })

  it.each(['not-a-url', `youtube.com/watch?v=${videoId}`])(
    'returns a failure result for an invalid URL: %s',
    expectFailure,
  )

  it.each([`ftp://youtu.be/${videoId}`, `ws://youtube.com/watch?v=${videoId}`])(
    'returns a failure result for a non-HTTP(S) URL: %s',
    expectFailure,
  )

  it.each([
    `https://example.com/watch?v=${videoId}`,
    `https://youtube.com.example.com/watch?v=${videoId}`,
  ])('returns a failure result for a non-YouTube host: %s', expectFailure)

  it.each([
    `https://youtube.com/${videoId}`,
    `https://youtube.com/shorts/${videoId}`,
    `https://youtube.com/embed/${videoId}`,
  ])('returns a failure result for an unsupported YouTube URL path: %s', expectFailure)

  it('returns a failure result when a watch URL has no "v" parameter', () => {
    expectFailure('https://youtube.com/watch?t=90')
  })

  it.each(['https://youtube.com/watch?v=', 'https://youtu.be/'])(
    'returns a failure result when the video ID is empty: %s',
    expectFailure,
  )

  it.each([
    'abcdefghij',
    'abcdefghijkl',
    'https://youtube.com/watch?v=abcdefghij',
    'https://youtube.com/watch?v=abcdefghijkl',
    'https://youtu.be/abcdefghij',
    'https://youtu.be/abcdefghijkl',
  ])('returns a failure result for an ID with an invalid length: %s', expectFailure)

  it.each([
    'abcdefghij!',
    'https://youtube.com/watch?v=abcdefghij!',
    'https://youtu.be/abcdefghij!',
  ])('returns a failure result for an ID containing invalid characters: %s', expectFailure)

  it('returns a failure result for a shortened URL with extra path segments', () => {
    expectFailure(`https://youtu.be/${videoId}/extra`)
  })
})
