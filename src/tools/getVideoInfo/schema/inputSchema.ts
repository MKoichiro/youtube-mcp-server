import { z } from 'zod'

/** 一回の Tool 呼び出しで受け付ける入力の最小件数． */
export const MIN_VIDEO_INPUTS = 1

/**
 * 一回の Tool 呼び出しで受け付ける入力の最大件数．
 *
 * @remarks
 * 重複する入力も件数に含む．YouTube API の公式上限ではなく，応答量を制限するアプリ側の設計値．
 */
export const MAX_VIDEO_INPUTS = 50

/**
 * 個別設定と共通設定のどちらでも省略された項目に適用する既定値．
 *
 * @remarks
 * resolveVideoOptions が適用し，公開スキーマと Tool の説明の文面にも同じ値を使う．
 * language は省略時に API へ送らないので，既定値を持たない．
 */
export const GET_VIDEO_INFO_DEFAULTS = {
  DEFAULT_DESCRIPTION_MAX_CHARS: 500,
  TAGS: false,
} as const

/**
 * 動画ごとに上書きできる設定．未知のキーを拒否する．
 *
 * @remarks
 * 省略を共通設定へ継承するため，スキーマには既定値を設定しない．
 * 既定値は resolveVideoOptions が適用する．
 */
export const videoLocalOptionsSchema = z.strictObject({
  descriptionMaxChars: z
    .int()
    .min(-1)
    .optional()
    .describe(
      `Maximum number of description characters to return. Defaults to ${GET_VIDEO_INFO_DEFAULTS.DEFAULT_DESCRIPTION_MAX_CHARS}. ` +
        'Use -1 for the full text, or 0 to omit description and descriptionTruncated.',
    ),
  tags: z
    .boolean()
    .optional()
    .describe(`Whether to return tags. Defaults to ${GET_VIDEO_INFO_DEFAULTS.TAGS}.`),
})

/**
 * 文字列が BCP 47 の言語タグの形式に合うかを返す．
 *
 * @remarks
 * 形式だけを確認し，YouTube が対応する言語かどうかは確認しない．
 * 正規化した値は使わず，入力の文字列をそのまま API へ渡す．
 *
 * @param value - 検証する文字列．
 * @returns 言語タグの形式に合う場合は true．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/i18nLanguages#snippet.hl | 言語コードが BCP 47 である根拠}
 */
const isLanguageTag = (value: string): boolean => {
  try {
    Intl.getCanonicalLocales(value)
    return true
  } catch {
    // 文字列の入力で発生するのは，形式不正を表す RangeError だけ．
    return false
  }
}

/** 全動画に共通の設定．個別設定と同じ項目に，希望言語を加える．未知のキーを拒否する． */
export const videoGlobalOptionsSchema = videoLocalOptionsSchema.extend({
  language: z
    .string()
    .refine(isLanguageTag, {
      error: 'Expected a BCP 47 language tag such as ja, en-GB, or zh-TW',
    })
    .optional()
    .describe(
      'Preferred language for titles and descriptions, as a BCP 47 language tag ' +
        'such as ja, en-GB, or zh-TW. Videos without that translation return their ' +
        'default-language text.',
    ),
})

/**
 * `get-video-info` が受け付ける，引数オブジェクトの形式．
 *
 * @remarks
 * 1 件の取得でも `videos` の配列で指定する．定義にないキーは拒否する．
 * 各要素の `video` は文字列だけを検証し，空文字も許可する．
 * URL の対応範囲や動画 ID の形式は，実行時に `handleGetVideoInfo` 内の `normalizeVideoId` が入力ごとに検証する．
 * API キーはサーバー設定から渡すため，MCP クライアント向けの入力には含めない．
 */
export const getVideoInfoInputSchema = z.strictObject({
  videos: z
    .array(
      z.strictObject({
        video: z
          .string()
          .describe(
            'An 11-character YouTube video ID or a supported watch, Shorts, live, embed, ' +
              'legacy /v/, or youtu.be URL. Mobile watch URLs, YouTube Music watch URLs, ' +
              'and youtube-nocookie.com embed URLs are also supported.',
          ),
        localOptions: videoLocalOptionsSchema
          .optional()
          .describe('Options for this video. Each one overrides the same option in globalOptions.'),
      }),
    )
    .min(MIN_VIDEO_INPUTS)
    .max(MAX_VIDEO_INPUTS)
    .describe(
      `Videos to look up, from ${MIN_VIDEO_INPUTS} to ${MAX_VIDEO_INPUTS} per call. ` +
        'Use an array even for a single video.',
    ),
  globalOptions: videoGlobalOptionsSchema
    .optional()
    .describe('Options for all videos, unless overridden by localOptions.'),
})

/** SDK が検証した，動画ごとの設定の型． */
export type VideoLocalOptions = z.infer<typeof videoLocalOptionsSchema>

/** SDK が検証した，全動画に共通の設定の型． */
export type VideoGlobalOptions = z.infer<typeof videoGlobalOptionsSchema>

/** SDK が検証した `get-video-info` の引数の型． */
export type GetVideoInfoInput = z.infer<typeof getVideoInfoInputSchema>
