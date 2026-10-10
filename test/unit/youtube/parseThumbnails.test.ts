import { describe, expect, it } from 'vitest'
import { parseThumbnails } from '../../../src/youtube/parseThumbnails.ts'

const url = 'https://example.com/default.jpg'

const expectFailure = (thumbnailsField: unknown): void => {
  const result = parseThumbnails(thumbnailsField)

  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.message).toMatch(/\S/)
  }
}

describe('parseThumbnails', () => {
  it('converts all thumbnail candidates into an array', () => {
    const thumbnailsField = {
      default: { url, width: 120, height: 90 },
      high: { url: 'https://example.com/high.jpg', width: 480, height: 360 },
    }

    const result = parseThumbnails(thumbnailsField)

    expect(result).toEqual({
      ok: true,
      thumbnails: [
        { url, width: 120, height: 90 },
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      ],
    })
  })

  it.each([
    { label: 'undefined', input: undefined },
    { label: 'null', input: null },
    { label: 'an empty object', input: {} },
  ])('returns an empty array for $label', ({ input }) => {
    const result = parseThumbnails(input)

    expect(result).toEqual({ ok: true, thumbnails: [] })
  })

  it('sets both dimensions to null when they are missing', () => {
    const result = parseThumbnails({ default: { url } })

    expect(result).toEqual({
      ok: true,
      thumbnails: [{ url, width: null, height: null }],
    })
  })

  it.each([
    { label: 'an array', input: [] },
    { label: 'a string', input: 'invalid' },
    { label: 'a number', input: 0 },
    { label: 'a boolean', input: false },
  ])('returns a failure result when the entire input is $label', ({ input }) => {
    expectFailure(input)
  })

  it.each([
    { label: 'undefined', input: undefined },
    { label: 'null', input: null },
    { label: 'an array', input: [] },
    { label: 'a string', input: 'invalid' },
    { label: 'a number', input: 0 },
    { label: 'a boolean', input: false },
  ])('returns a failure result when a candidate is $label', ({ input }) => {
    expectFailure({ default: input })
  })

  it('returns a failure result when the URL is missing', () => {
    expectFailure({ default: { width: 120, height: 90 } })
  })

  it.each([
    { label: 'undefined', input: undefined },
    { label: 'null', input: null },
    { label: 'an empty string', input: '' },
    { label: 'a number', input: 123 },
    { label: 'a boolean', input: true },
    { label: 'an array', input: [] },
    { label: 'an object', input: {} },
  ])('returns a failure result when the URL is $label', ({ input }) => {
    expectFailure({ default: { url: input, width: 120, height: 90 } })
  })

  describe.each(['width', 'height'])('%s', (dimension) => {
    it('normalizes a missing value to null', () => {
      const thumbnail = dimension === 'width' ? { url, height: 90 } : { url, width: 120 }

      const result = parseThumbnails({ default: thumbnail })

      expect(result).toEqual({
        ok: true,
        thumbnails: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    it.each([
      { label: 'undefined', input: undefined },
      { label: 'null', input: null },
    ])('normalizes $label to null', ({ input }) => {
      const result = parseThumbnails({
        default: { url, width: 120, height: 90, [dimension]: input },
      })

      expect(result).toEqual({
        ok: true,
        thumbnails: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    it.each([0, Number.MAX_SAFE_INTEGER])('preserves the boundary value %s', (value) => {
      const result = parseThumbnails({
        default: { url, width: 120, height: 90, [dimension]: value },
      })

      expect(result).toEqual({
        ok: true,
        thumbnails: [{ url, width: 120, height: 90, [dimension]: value }],
      })
    })

    it.each([
      { label: 'a negative number', input: -1 },
      { label: 'a fractional number', input: 0.5 },
      { label: 'NaN', input: NaN },
      { label: 'positive infinity', input: Infinity },
      { label: 'negative infinity', input: -Infinity },
      { label: 'an unsafe integer', input: Number.MAX_SAFE_INTEGER + 1 },
      { label: 'a numeric string', input: '120' },
      { label: 'a boolean', input: true },
      { label: 'an array', input: [] },
      { label: 'an object', input: {} },
    ])('returns a failure result for $label', ({ input }) => {
      expectFailure({ default: { url, width: 120, height: 90, [dimension]: input } })
    })
  })

  it('returns a failure result when an invalid candidate follows a valid candidate', () => {
    expectFailure({
      default: { url, width: 120, height: 90 },
      high: { url: '', width: 480, height: 360 },
    })
  })
})
