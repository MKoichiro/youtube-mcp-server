import { describe, expect, it } from 'vitest'

import { createVideosRequest } from '#src/tools/getVideoInfo/createVideosRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createVideosRequestSuite } from '#test/cases/unit/tools/getVideoInfo/createVideosRequest'
import { YTF } from '#test/fixtures/youtube'

const cases = createVideosRequestSuite.cases

describe('createVideosRequest', () => {
  it.each(
    caseRows(cases.inclusionFlags, {
      neither: {
        options: [
          { descriptionMaxChars: 0, tags: false },
          { descriptionMaxChars: 0, tags: false },
        ],
        includeDescription: false,
        includeTags: false,
      },
      descriptionOnly: {
        options: [
          { descriptionMaxChars: 0, tags: false },
          { descriptionMaxChars: -1, tags: false },
        ],
        includeDescription: true,
        includeTags: false,
      },
      tagsOnly: {
        options: [
          { descriptionMaxChars: 0, tags: false },
          { descriptionMaxChars: 0, tags: true },
        ],
        includeDescription: false,
        includeTags: true,
      },
      differentVideos: {
        options: [
          { descriptionMaxChars: 120, tags: false },
          { descriptionMaxChars: 0, tags: true },
        ],
        includeDescription: true,
        includeTags: true,
      },
    }),
  )('$name', ({ data }) => {
    // Request descriptions or tags from the API if any input needs the corresponding field.
    expect(createVideosRequest([YTF.VIDEO_ID.DEFAULT, 'abcdefghijk'], data.options)).toEqual({
      videoIds: [YTF.VIDEO_ID.DEFAULT, 'abcdefghijk'],
      includeDescription: data.includeDescription,
      includeTags: data.includeTags,
    })
  })

  it.each(
    caseRows(cases.language, {
      omitted: undefined,
      supplied: 'EN-us',
    }),
  )('$name', ({ data: language }) => {
    const request = createVideosRequest(
      [YTF.VIDEO_ID.DEFAULT],
      [{ descriptionMaxChars: 500, tags: false }],
      language,
    )

    // Preserve the supplied language and omit the key entirely when no language is set.
    if (language === undefined) {
      expect(request).not.toHaveProperty('language')
    } else {
      expect(request.language).toBe(language)
    }
  })

  it(caseTitle(cases.copiesVideoIds), () => {
    const videoIds = Object.freeze(['abcdefghijk', YTF.VIDEO_ID.DEFAULT])
    const options = Object.freeze([
      Object.freeze({ descriptionMaxChars: 500, tags: false }),
      Object.freeze({ descriptionMaxChars: 0, tags: true }),
    ])

    const request = createVideosRequest(videoIds, options)

    // Preserve the order of distinct IDs and pass a copy of the array to the API request.
    expect(request.videoIds).toEqual(['abcdefghijk', YTF.VIDEO_ID.DEFAULT])
    expect(request.videoIds).not.toBe(videoIds)
    expect(videoIds).toEqual(['abcdefghijk', YTF.VIDEO_ID.DEFAULT])
    expect(options).toEqual([
      { descriptionMaxChars: 500, tags: false },
      { descriptionMaxChars: 0, tags: true },
    ])
  })

  it(caseTitle(cases.duplicateVideoOptions), () => {
    const options = Object.freeze([
      Object.freeze({ descriptionMaxChars: 0, tags: false }),
      Object.freeze({ descriptionMaxChars: -1, tags: true }),
    ])

    // Keep per-input options for duplicate videos and combine retrieval requirements for the unique ID.
    const request = createVideosRequest([YTF.VIDEO_ID.DEFAULT], options)

    expect(request).toEqual({
      videoIds: [YTF.VIDEO_ID.DEFAULT],
      includeDescription: true,
      includeTags: true,
    })
    expect(options).toEqual([
      { descriptionMaxChars: 0, tags: false },
      { descriptionMaxChars: -1, tags: true },
    ])
  })

  it(caseTitle(cases.emptyInput), () => {
    // Deciding whether to send an empty ID array occurs outside this aggregation.
    expect(createVideosRequest([], [])).toEqual({
      videoIds: [],
      includeDescription: false,
      includeTags: false,
    })
  })
})
