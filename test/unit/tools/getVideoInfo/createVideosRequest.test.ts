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
    // 説明文・タグのどちらも，必要とする入力が 1 件でもあれば API へ要求する．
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

    // 言語は書き換えず，省略時は undefined のキー自体も作らない．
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

    // 一意な ID の順序を保ち，API 要求用には元配列のコピーを渡す．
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

    // 同じ動画の 2 入力は個別設定を残し，重複除去済み ID 1 件へ必要な取得条件を集約する．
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
    // 空の ID 配列を送信するかの判断は，この集計処理では行わない．
    expect(createVideosRequest([], [])).toEqual({
      videoIds: [],
      includeDescription: false,
      includeTags: false,
    })
  })
})
