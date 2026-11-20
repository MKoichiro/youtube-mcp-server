import { describe, expect, it } from 'vitest'

import { projectVideoInfo } from '#src/tools/getVideoInfo/projectVideoInfo'
import { videoInfoSchema } from '#src/tools/getVideoInfo/schema/structuredContentSchema'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { projectVideoInfoSuite } from '#test/cases/unit/tools/getVideoInfo/projectVideoInfo'
import { YTF } from '#test/fixtures/youtube'

const cases = projectVideoInfoSuite.cases

const RETRIEVED_AT = '2026-10-30T00:00:00.000Z'

/** 入力の設定によらず，値を変えずに公開する項目． */
const commonFields = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  title: 'Test video',
  channelId: 'test-channel-id',
  channelTitle: 'Test channel',
  publishedAt: '2026-01-02T03:04:05.000Z',
  durationSeconds: 3723,
  thumbnails: [{ url: 'https://example.com/high.jpg', width: 480, height: 360 }],
  normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
  statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
  hasManualCaptions: true,
  defaultLanguage: 'ja',
  defaultAudioLanguage: 'ja',
  liveStatus: 'none' as const,
  liveStreamingDetails: {
    scheduledStartTime: '2026-01-01T00:00:00.000Z',
    actualStartTime: '2026-01-01T00:01:00.000Z',
    actualEndTime: '2026-01-01T01:00:00.000Z',
  },
}

const metadata: VideoMetadata = {
  ...commonFields,
  description: 'あいうえお',
  tags: ['music'],
}

/** 説明文とタグの有無に関わらない項目を含む，公開結果の期待値を作る． */
const expectedInfo = (fields: Record<string, unknown>) => ({
  ...commonFields,
  ...fields,
  retrievedAt: RETRIEVED_AT,
})

describe('projectVideoInfo', () => {
  // 上限ちょうどと全文は短縮ではなく，他の項目も変わらない．
  it.each(
    caseRows(cases.descriptionLimit, {
      truncated: { maxChars: 3, description: 'あいう', truncated: true },
      exactLength: { maxChars: 5, description: 'あいうえお', truncated: false },
      largerLimit: { maxChars: 500, description: 'あいうえお', truncated: false },
      fullDescription: { maxChars: -1, description: 'あいうえお', truncated: false },
    }),
  )('$name', ({ data: { maxChars, description, truncated } }) => {
    const result = projectVideoInfo(
      metadata,
      { descriptionMaxChars: maxChars, tags: false },
      RETRIEVED_AT,
    )

    expect(result).toStrictEqual(expectedInfo({ description, descriptionTruncated: truncated }))
  })

  // 欠損と空文字列は値を保持し，短縮扱いにしない．
  it.each(
    caseRows(cases.missingOrEmptyDescription, {
      nullWithLimit: { description: null, maxChars: 3 },
      nullWithFull: { description: null, maxChars: -1 },
      emptyWithLimit: { description: '', maxChars: 3 },
      emptyWithFull: { description: '', maxChars: -1 },
    }),
  )('$name', ({ data: { description, maxChars } }) => {
    const result = projectVideoInfo(
      { ...metadata, description },
      { descriptionMaxChars: maxChars, tags: false },
      RETRIEVED_AT,
    )

    expect(result).toStrictEqual(expectedInfo({ description, descriptionTruncated: false }))
  })

  // 上限 0 は説明文の省略を表すので，キー自体を持たない．
  it.each(
    caseRows(cases.omittedDescription, {
      text: 'あいうえお',
      null: null,
    }),
  )('$name', ({ data: description }) => {
    const result = projectVideoInfo(
      { ...metadata, description },
      { descriptionMaxChars: 0, tags: false },
      RETRIEVED_AT,
    )

    expect(result).toStrictEqual(expectedInfo({}))
  })

  // タグの有無は入力の設定だけで決まり，タグがない動画でも指定すれば空配列を返す．
  it.each(
    caseRows(cases.tags, {
      omitted: { tags: ['music'], option: false, expected: {} },
      included: { tags: ['music', 'live'], option: true, expected: { tags: ['music', 'live'] } },
      empty: { tags: [], option: true, expected: { tags: [] } },
    }),
  )('$name', ({ data: { tags, option, expected } }) => {
    const result = projectVideoInfo(
      { ...metadata, tags },
      { descriptionMaxChars: 0, tags: option },
      RETRIEVED_AT,
    )

    expect(result).toStrictEqual(expectedInfo(expected))
  })

  // 同じ内部情報を複数の入力へ使うので，凍結した入力でも例外なく新しい結果を作る．
  it(caseTitle(cases.preservesInputs), () => {
    const frozenMetadata: VideoMetadata = Object.freeze({
      ...metadata,
      thumbnails: Object.freeze(metadata.thumbnails.map((thumbnail) => Object.freeze(thumbnail))),
      statistics: Object.freeze({ ...metadata.statistics }),
      liveStreamingDetails: Object.freeze({ ...metadata.liveStreamingDetails }),
      tags: Object.freeze([...metadata.tags]),
    })
    const options = Object.freeze({ descriptionMaxChars: 3, tags: true })

    expect(projectVideoInfo(frozenMetadata, options, RETRIEVED_AT)).toStrictEqual(
      expectedInfo({ description: 'あいう', descriptionTruncated: true, tags: ['music'] }),
    )
    expect(frozenMetadata).toStrictEqual(metadata)
    expect(options).toStrictEqual({ descriptionMaxChars: 3, tags: true })
  })

  // 重複入力の片方の結果を変更しても，別の結果と内部情報へ影響しない．
  it(caseTitle(cases.independentResults), () => {
    const options = { descriptionMaxChars: -1, tags: true }
    const first = projectVideoInfo(metadata, options, RETRIEVED_AT)
    const second = projectVideoInfo(metadata, options, RETRIEVED_AT)

    first.thumbnails.push({ url: 'https://example.com/added.jpg', width: null, height: null })
    first.tags?.push('added')
    first.statistics.viewCount = '0'
    first.liveStreamingDetails.actualEndTime = null

    expect(first.thumbnails[0]).not.toBe(second.thumbnails[0])
    expect(second.thumbnails).toStrictEqual(commonFields.thumbnails)
    expect(second.tags).toStrictEqual(['music'])
    expect(second.statistics).toStrictEqual(commonFields.statistics)
    expect(second.liveStreamingDetails).toStrictEqual(commonFields.liveStreamingDetails)
    expect(metadata.thumbnails).toStrictEqual(commonFields.thumbnails)
    expect(metadata.tags).toStrictEqual(['music'])
    expect(metadata.statistics).toStrictEqual(commonFields.statistics)
    expect(metadata.liveStreamingDetails).toStrictEqual(commonFields.liveStreamingDetails)
  })

  // 実際に作る結果が，SDK の出力検証で使う公開スキーマに合うことを確認する．
  it.each(
    caseRows(cases.publishedResults, {
      truncated: { description: 'あいうえお', maxChars: 3 },
      full: { description: 'あいうえお', maxChars: -1 },
      omitted: { description: 'あいうえお', maxChars: 0 },
      unavailable: { description: null, maxChars: 3 },
    }),
  )('$name', ({ data: { description, maxChars } }) => {
    const result = projectVideoInfo(
      { ...metadata, description },
      { descriptionMaxChars: maxChars, tags: true },
      RETRIEVED_AT,
    )

    expect(videoInfoSchema.safeParse(result).success).toBe(true)
  })

  // 説明文と短縮フラグの相互条件は，公開スキーマの追加検査で拒否する．
  it.each(
    caseRows(cases.invalidDescriptionPair, {
      descriptionOnly: { description: 'あいう' },
      flagOnly: { descriptionTruncated: false },
      truncatedNull: { description: null, descriptionTruncated: true },
    }),
  )('$name', ({ data: fields }) => {
    const result = videoInfoSchema.safeParse(expectedInfo(fields))

    expect(result.error?.issues.map(({ path }) => path)).toEqual([['descriptionTruncated']])
  })
})
