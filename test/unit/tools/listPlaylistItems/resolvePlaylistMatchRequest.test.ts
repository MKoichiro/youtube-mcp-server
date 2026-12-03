import { describe, expect, it, vi } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { resolvePlaylistMatchRequest } from '#src/tools/listPlaylistItems/resolvePlaylistMatchRequest'
import * as videoReferences from '#src/videoId'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolvePlaylistMatchRequestSuite } from '#test/cases/unit/tools/listPlaylistItems/resolvePlaylistMatchRequest'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = resolvePlaylistMatchRequestSuite.cases
const playlistId = 'PL_study-1'
const url = 'https://www.youtube.com/playlist?si=share&list=PL%5Fstudy-1'
const first = YTF.VIDEO_ID.DEFAULT
const second = YTF.VIDEO_ID.HTTP_403
const third = YTF.VIDEO_ID.MISSING
const invalidVideo = ' ' + first + ' '
const invalidError = { code: 2001, message: new AppError(EN.INPUT_INVALID_VIDEO).message }
const invalidIdUrl = 'https://youtu.be/short'
const invalidIdError = { code: 2005, message: new AppError(EN.INPUT_INVALID_VIDEO_ID).message }

describe('resolvePlaylistMatchRequest', () => {
  it.each(
    caseRows(cases.valid, {
      raw: playlistId,
      url,
    }),
  )('$name', ({ data: playlist }) => {
    const match = [
      'https://youtu.be/' + first + '?t=30',
      second,
      first,
      'https://www.youtube.com/watch?v=' + third + '&list=' + playlistId,
      'https://www.youtube.com/shorts/' + second,
      second,
    ] as const
    expect(resolvePlaylistMatchRequest(playlist, match)).toStrictEqual(
      success({
        playlistId,
        videoIds: [first, second, third],
        inputErrors: [],
      }),
    )
  })

  it.each(
    caseRows(cases.invalidPlaylist, {
      raw: 'PL invalid',
      url: 'https://www.youtube.com/playlist?list=A&list=B',
    }),
  )('$name', ({ data: playlist }) => {
    using normalizeVideo = vi.spyOn(videoReferences, 'normalizeVideoId')
    const result = resolvePlaylistMatchRequest(playlist, [invalidVideo, first])
    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.INPUT_INVALID_PLAYLIST)
    expect(error.code).toBe(2007)
    expect(normalizeVideo).not.toHaveBeenCalled()
    expect(result).not.toHaveProperty('data')
  })

  it(caseTitle(cases.mixed), () => {
    const result = resolvePlaylistMatchRequest(playlistId, [
      invalidVideo,
      'https://youtu.be/' + second,
      invalidIdUrl,
      first,
      second,
      invalidVideo,
    ])
    expect(result).toStrictEqual(
      success({
        playlistId,
        videoIds: [second, first],
        inputErrors: [
          { input: invalidVideo, error: invalidError },
          { input: invalidIdUrl, error: invalidIdError },
          { input: invalidVideo, error: invalidError },
        ],
      }),
    )
  })

  it(caseTitle(cases.allInvalid), () => {
    const badProtocol = 'ftp://youtu.be/' + first
    const badHost = 'https://example.org/watch?v=' + first
    const unsupportedPage = 'https://www.youtube.com/watch?list=' + playlistId
    const result = resolvePlaylistMatchRequest(url, [badProtocol, badHost, unsupportedPage])
    expect(result).toStrictEqual(
      success({
        playlistId,
        videoIds: [],
        inputErrors: [
          {
            input: badProtocol,
            error: { code: 2002, message: new AppError(EN.INPUT_UNSUPPORTED_PROTOCOL).message },
          },
          {
            input: badHost,
            error: { code: 2003, message: new AppError(EN.INPUT_UNSUPPORTED_HOST).message },
          },
          {
            input: unsupportedPage,
            error: { code: 2004, message: new AppError(EN.INPUT_UNSUPPORTED_URL).message },
          },
        ],
      }),
    )
  })
})
