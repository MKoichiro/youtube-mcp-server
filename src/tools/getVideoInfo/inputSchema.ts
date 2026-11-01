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
 * 動画ごとに上書きできる設定．未知のキーを拒否する．
 *
 * @remarks
 * 省略を共通設定へ継承するため，スキーマには既定値を設定しない．
 * 既定値は resolveVideoOptions が適用する．
 */
export const videoLocalOptionsSchema = z.strictObject({
  descriptionMaxChars: z.number().int().min(-1).optional(),
  tags: z.boolean().optional(),
})

/** 全動画に共通の設定．個別設定と同じ項目に，希望言語を加える．未知のキーを拒否する． */
export const videoGlobalOptionsSchema = videoLocalOptionsSchema.extend({
  language: z.string().min(1).optional(),
})

/**
 * `get-video-info` が受け付ける，引数オブジェクトの形式．
 *
 * @remarks
 * 1 件の取得でも `videos` の配列で指定する．定義にないキーは拒否する．
 * `localOptions`・`globalOptions` は受け付けるが，取得結果へはまだ適用しない．
 * 各要素の `video` は文字列だけを検証し，空文字も許可する．
 * URL の対応範囲や動画 ID の形式は，実行時に `getVideoInfo` 内の `normalizeVideoId` が入力ごとに検証する．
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
        localOptions: videoLocalOptionsSchema.optional(),
      }),
    )
    .min(MIN_VIDEO_INPUTS)
    .max(MAX_VIDEO_INPUTS)
    .describe(
      `Videos to look up, from ${MIN_VIDEO_INPUTS} to ${MAX_VIDEO_INPUTS} per call. ` +
        'Use an array even for a single video.',
    ),
  globalOptions: videoGlobalOptionsSchema.optional(),
})

/** SDK が検証した，動画ごとの設定の型． */
export type VideoLocalOptions = z.infer<typeof videoLocalOptionsSchema>

/** SDK が検証した，全動画に共通の設定の型． */
export type VideoGlobalOptions = z.infer<typeof videoGlobalOptionsSchema>

/** SDK が検証した `get-video-info` の引数の型． */
export type GetVideoInfoInput = z.infer<typeof getVideoInfoInputSchema>
