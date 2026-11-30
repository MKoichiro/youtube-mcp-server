import { describe, expect, it } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { parseLikedPlaylistId } from '#src/youtubeDataApi/channels/parseLikedPlaylistId'
import { caseRows } from '#test/cases/helpers'
import { parseLikedPlaylistIdSuite } from '#test/cases/unit/youtubeDataApi/channels/parseLikedPlaylistId'
import { expectAuthFailure, expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseLikedPlaylistIdSuite.cases
const channelId = 'selected-channel'
const detailsPath = '$.items.0.contentDetails'
const relatedPath = detailsPath + '.relatedPlaylists'
const likesPath = relatedPath + '.likes'

describe('parseLikedPlaylistId', () => {
  it.each(caseRows(cases.valid, { liked: 'LL123', other: 'a_2-3' }))('$name', ({ data: likes }) => {
    const channel = { id: channelId, contentDetails: { relatedPlaylists: { likes } } }
    expect(parseLikedPlaylistId({ items: [channel] }, channelId)).toStrictEqual(success(likes))
  })

  it.each(
    caseRows(cases.channel, {
      envelope: { page: {}, name: EN.YOUTUBE_RESPONSE_INVALID, code: 3006 },
      ambiguous: {
        page: { items: [{ id: channelId }], nextPageToken: 'next' },
        name: EN.AUTH_CHANNEL_UNCONFIRMED,
        code: 3205,
      },
    }),
  )('$name', ({ data: { page, name, code } }) => {
    expectAuthFailure(parseLikedPlaylistId(page, channelId), name, code)
  })

  it.each(
    caseRows(cases.mismatch, {
      valid: { contentDetails: { relatedPlaylists: { likes: 'LL123' } } },
      absent: {},
      malformed: { contentDetails: 42 },
    }),
  )('$name', ({ data }) => {
    const page = { items: [{ id: 'different-channel', ...data }] }
    expectAuthFailure(parseLikedPlaylistId(page, channelId), EN.AUTH_CHANNEL_TOKEN_MISMATCH, 3211)
  })

  it.each(
    caseRows(cases.absent, {
      noDetails: {},
      nullDetails: { contentDetails: null },
      noRelated: { contentDetails: {} },
      nullRelated: { contentDetails: { relatedPlaylists: null } },
      noLikes: { contentDetails: { relatedPlaylists: {} } },
      nullLikes: { contentDetails: { relatedPlaylists: { likes: null } } },
    }),
  )('$name', ({ data }) => {
    const page = { items: [{ id: channelId, ...data }] }
    expectAuthFailure(parseLikedPlaylistId(page, channelId), EN.LIKED_PLAYLIST_ID_UNAVAILABLE, 3234)
  })

  it.each(
    caseRows(cases.invalid, {
      details: { contentDetails: 42, path: detailsPath },
      related: { contentDetails: { relatedPlaylists: [] }, path: relatedPath },
      nonText: { contentDetails: { relatedPlaylists: { likes: 42 } }, path: likesPath },
      empty: { contentDetails: { relatedPlaylists: { likes: '' } }, path: likesPath },
      whitespace: { contentDetails: { relatedPlaylists: { likes: 'a b' } }, path: likesPath },
      url: {
        contentDetails: {
          relatedPlaylists: { likes: 'https://www.youtube.com/playlist?list=LL123' },
        },
        path: likesPath,
      },
    }),
  )('$name', ({ data: { contentDetails, path } }) => {
    const page = { items: [{ id: channelId, contentDetails }] }
    const error = expectFailureResult(parseLikedPlaylistId(page, channelId))
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params.details).toHaveLength(1)
    expect(error.params).toHaveProperty('details.0.path', path)
    expect(error.params).toHaveProperty('details.0.message', expect.stringMatching(/\S/))
    expect(error).not.toHaveProperty('cause')
  })
})
