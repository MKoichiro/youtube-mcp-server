import { describe, expect, it, vi } from 'vitest'

import { commentSnippetSchema } from '#src/youtubeDataApi/comments/commentSnippetSchema'
import { caseRows } from '#test/cases/helpers'
import { commentSnippetSchemaSuite } from '#test/cases/unit/youtubeDataApi/comments/commentSnippetSchema'

const cases = commentSnippetSchemaSuite.cases
const authorId = 'UC' + 'a'.repeat(22)
const ownerId = 'UC' + 'b'.repeat(22)
const viewerId = 'UC' + 'c'.repeat(22)
const signedImage = 'https://example.com/attachment.gif?sig=x%2By'
const profileImage = 'https://example.com/profile.jpg'
const publicSnippet = {
  moderationStatus: 'published',
  textDisplay: 'First line\nSecond line',
  textOriginal: 'Original text',
  imageUrl: signedImage,
  publishedAt: '2026-12-01T14:20:05+09:00',
  updatedAt: '2026-12-02T08:00:00Z',
  likeCount: 7,
  viewerRating: 'like',
  authorDisplayName: '@Writer',
  authorChannelId: { value: authorId },
  authorChannelUrl: 'https://www.youtube.com/channel/' + authorId,
  channelId: ownerId,
  authorProfileImageUrl: profileImage,
  viewerChannelId: viewerId,
}
const missing = {
  text: null,
  textOriginal: null,
  imageUrl: null,
  publishedAt: null,
  updatedAt: null,
  likeCount: null,
  viewerRating: null,
  authorDisplayName: null,
  authorChannelId: null,
  authorChannelUrl: null,
  videoChannelId: null,
}

describe('commentSnippetSchema', () => {
  it.each(
    caseRows(cases.public, {
      complete: {
        snippet: publicSnippet,
        expected: {
          text: publicSnippet.textDisplay,
          textOriginal: publicSnippet.textOriginal,
          imageUrl: signedImage,
          publishedAt: publicSnippet.publishedAt,
          updatedAt: publicSnippet.updatedAt,
          likeCount: 7,
          viewerRating: 'like',
          authorDisplayName: '@Writer',
          authorChannelId: authorId,
          authorChannelUrl: publicSnippet.authorChannelUrl,
          videoChannelId: ownerId,
        },
      },
      empty: {
        snippet: { textDisplay: '', likeCount: 0, viewerRating: 'none' },
        expected: { ...missing, text: '', likeCount: 0, viewerRating: 'none' },
      },
      originalOnly: {
        snippet: { textOriginal: 'Original', viewerRating: 'dislike' },
        expected: { ...missing, textOriginal: 'Original', viewerRating: 'dislike' },
      },
      attachmentOnly: {
        snippet: { imageUrl: signedImage },
        expected: { ...missing, imageUrl: signedImage },
      },
      profileOnly: {
        snippet: {
          authorDisplayName: '@Writer',
          authorProfileImageUrl: profileImage,
          viewerChannelId: viewerId,
        },
        expected: { ...missing, authorDisplayName: '@Writer' },
      },
      omitted: { snippet: {}, expected: missing },
      explicitNull: {
        snippet: {
          textDisplay: null,
          textOriginal: null,
          imageUrl: null,
          publishedAt: null,
          updatedAt: null,
          likeCount: null,
          viewerRating: null,
          authorDisplayName: null,
          authorChannelId: null,
          authorChannelUrl: null,
          channelId: null,
        },
        expected: missing,
      },
      absentAuthorId: { snippet: { authorChannelId: {} }, expected: missing },
      nullAuthorId: { snippet: { authorChannelId: { value: null } }, expected: missing },
    }),
  )('$name', ({ data: { snippet, expected } }) => {
    expect(commentSnippetSchema.parse(snippet)).toStrictEqual(expected)
  })

  it.each(
    caseRows(cases.excluded, {
      held: 'heldForReview',
      spam: 'likelySpam',
      rejected: 'rejected',
    }),
  )('$name', ({ data: moderationStatus }) => {
    const read = vi.fn()
    const field = { enumerable: true, get: read }
    const snippet = Object.defineProperties(
      { moderationStatus },
      {
        textDisplay: field,
        textOriginal: field,
        authorChannelId: field,
      },
    )
    expect(commentSnippetSchema.parse(snippet)).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalid, {
      missing: undefined,
      nullSnippet: null,
      array: [],
      unknownStatus: { moderationStatus: 'unknown', textDisplay: 'Hidden' },
      nullStatus: { moderationStatus: null },
      undefinedStatus: { moderationStatus: undefined },
      numericStatus: { moderationStatus: 1 },
      display: { textDisplay: 3 },
      original: { textOriginal: {} },
      image: { imageUrl: false },
      publication: { publishedAt: '2026-02-31T00:00:00Z' },
      update: { updatedAt: '2026-01-01T00:00:00' },
      countString: { likeCount: '3' },
      negative: { likeCount: -1 },
      fraction: { likeCount: 0.5 },
      unsafe: { likeCount: Number.MAX_SAFE_INTEGER + 1 },
      rating: { viewerRating: 'unknown' },
      authorName: { authorDisplayName: 5 },
      authorObject: { authorChannelId: authorId },
      authorValue: { authorChannelId: { value: 'bad-id' } },
      authorUrl: { authorChannelUrl: [] },
      owner: { channelId: 'bad-id' },
    }),
  )('$name', ({ data }) => {
    expect(commentSnippetSchema.safeParse(data).success).toBe(false)
  })
})
