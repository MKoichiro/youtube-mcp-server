import { describe, expect, it } from 'vitest'

import { createVideosListParams } from '#src/youtubeDataApi/videoInfo/createVideosListParams'
import type { VideosRequest } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createVideosListParamsSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/createVideosListParams'
import { YTF } from '#test/fixtures/youtube'

const cases = createVideosListParamsSuite.cases
const videoIds = [YTF.VIDEO_ID.DEFAULT, 'abcdefghijk']
const videosRequest: VideosRequest = { videoIds, includeDescription: true, includeTags: false }

describe('createVideosListParams', () => {
  it.each(
    caseRows(cases.language, {
      omitted: { request: videosRequest, languageParams: {} },
      supplied: {
        request: { ...videosRequest, language: 'EN-us' },
        languageParams: { hl: 'EN-us' },
      },
    }),
  )('$name', ({ data: { request, languageParams } }) => {
    // Use a comparison that distinguishes undefined properties from omitted keys.
    expect(createVideosListParams(request)).toStrictEqual({
      id: videoIds,
      part: ['snippet', 'contentDetails', 'statistics', 'liveStreamingDetails'],
      ...languageParams,
    })
  })

  it(caseTitle(cases.emptyVideoIds), () => {
    expect(() => createVideosListParams({ ...videosRequest, videoIds: [] })).toThrow(RangeError)
  })
})
