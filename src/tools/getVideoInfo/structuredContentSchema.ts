import { z } from 'zod'

/**
 * 検証・変換済みの動画情報について，MCP 出力の項目を定義する．
 *
 * @remarks
 * description・descriptionTruncated・tags 以外の全キーを必須とし，
 * 取得できない値は項目ごとに null または空配列で表す．
 * thumbnails は常に配列とし，この応答に含める候補がない場合は [] とする．
 * API 側の未提供と明示的な空一覧は区別せず，動画に画像が存在しないことまでは表さない．
 * YouTube API の応答の検証，欠損補完，日時・期間・サムネイルの変換は videosResponseSchema と parseVideosResponse が担当する．
 * parseVideosResponse の各動画情報では，publishedAt は UTC の ISO 8601 文字列または null となる．
 * 日時・URL・ID は文字列として検証し，ここでは書式を追加検証しない．
 * サムネイル URL が空でないことの検証は API 応答の解析時に行う．
 * 秒数とサムネイルの寸法は，null または非負の安全な整数として検証する．
 * 統計値は数値へ変換しない文字列とし，10 進数字であることは API 応答の解析時に検証する．
 *
 * description と descriptionTruncated は，両方を含めるか両方を省略する．
 * description が null なら，descriptionTruncated は false とする．
 * これらの相互条件は，JSON Schema へ自動では表現されない．
 *
 * VideoInfo の型の導出に使い，MCP 出力の検証は SDK が担当する．
 * アプリ側では，解析後にこのスキーマで再検証する処理を追加しない．
 */
export const videoInfoSchema = z
  .object({
    /** 動画 ID．parseVideosResponse の各動画情報では，検証済みの 11 文字． */
    videoId: z.string(),
    /** 動画タイトル．取得できない場合は null． */
    title: z.string().nullable(),
    /** 投稿元チャンネルの ID．取得できない場合は null． */
    channelId: z.string().nullable(),
    /** 投稿元チャンネルの表示名．取得できない場合は null． */
    channelTitle: z.string().nullable(),
    /** 公開日時を表す UTC の ISO 8601 文字列．取得できない場合は null． */
    publishedAt: z
      .string()
      .nullable()
      .describe('Publication date and time in UTC ISO 8601 format.'),
    /** 動画時間の総秒数を表す非負の安全な整数．取得できない場合と，配信中・配信予定で長さが決まっていない場合は null． */
    durationSeconds: z
      .number()
      .int()
      .nonnegative()
      .nullable()
      .describe(
        'Duration in seconds. Null when unavailable, or for live and upcoming streams whose length is not known yet.',
      ),
    /** この応答に含めるサムネイル候補の一覧．候補がない場合は空配列． */
    thumbnails: z.array(
      z.object({
        /** サムネイルの URL 文字列． */
        url: z.string(),
        /** 幅（ピクセル）を表す非負の安全な整数．取得できない場合は null． */
        width: z.number().int().nonnegative().nullable(),
        /** 高さ（ピクセル）を表す非負の安全な整数．取得できない場合は null． */
        height: z.number().int().nonnegative().nullable(),
      }),
    ),
    /** 動画 ID から組み立てた https://www.youtube.com/watch?v=... 形式の URL． */
    normalizedVideoUrl: z.string(),
    /** 再生回数・高評価数・コメント数．各値は 10 進数字の文字列で，取得できない場合は null． */
    statistics: z
      .object({
        viewCount: z.string().nullable(),
        likeCount: z.string().nullable(),
        commentCount: z.string().nullable(),
      })
      .describe(
        'View, like, and comment counts as decimal strings. ' +
          'A count is null when YouTube does not return it, for example commentCount when comments are disabled.',
      ),
    /** 自動生成以外の字幕がある場合に true．取得できない場合は null． */
    hasManualCaptions: z
      .boolean()
      .nullable()
      .describe(
        'Whether the video has captions other than auto-generated ones. ' +
          'False does not mean that auto-generated captions are unavailable.',
      ),
    /** 動画のタイトルと説明文の既定言語．取得できない場合は null． */
    defaultLanguage: z
      .string()
      .nullable()
      .describe(
        'Default language of the video title and description. It is not the language of the returned text.',
      ),
    /** 動画の既定の音声言語．取得できない場合は null． */
    defaultAudioLanguage: z.string().nullable().describe('Default audio language of the video.'),
    /** 配信の状態．取得できない場合は null． */
    liveStatus: z
      .enum(['none', 'upcoming', 'live'])
      .nullable()
      .describe(
        'Live broadcast status. "none" is used both for regular videos and for live streams that have ended. ' +
          'Use liveStreamingDetails.actualEndTime to tell them apart.',
      ),
    /** 配信の予定・開始・終了の日時．各値は UTC の ISO 8601 文字列で，取得できない場合は null． */
    liveStreamingDetails: z
      .object({
        scheduledStartTime: z.string().nullable(),
        actualStartTime: z.string().nullable(),
        actualEndTime: z.string().nullable(),
      })
      .describe(
        'Scheduled start, actual start, and actual end times of a live stream in UTC ISO 8601 format. ' +
          'All are null for videos that are not live streams.',
      ),
    /** 入力の上限を適用した説明文．取得できない場合は null，上限 0 ならキーを省略する． */
    description: z.string().nullable().optional(),
    /** サーバーが説明文を短くした場合に true．description と同時に存在する． */
    descriptionTruncated: z.boolean().optional(),
    /** タグの一覧．タグの返却を指定した入力だけキーを持ち，タグがない場合は空配列． */
    tags: z.array(z.string()).optional(),
    /** API の応答を取得した日時を表す UTC の ISO 8601 文字列．同じ取得の各結果で共有する． */
    retrievedAt: z.string(),
  })
  .superRefine(({ description, descriptionTruncated }, ctx) => {
    if ((description === undefined) !== (descriptionTruncated === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['descriptionTruncated'],
        message: 'Expected description and descriptionTruncated to be provided together',
      })
    }

    if (description === null && descriptionTruncated === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['descriptionTruncated'],
        message: 'Expected descriptionTruncated to be false when description is null',
      })
    }
  })

/**
 * 入力単位の失敗を表す，公開用の番号とメッセージを定義する．
 *
 * @remarks
 * URL／ID の形式不正（2001〜2005）と，動画単位の応答不正（3006）に使う．
 * AppError の code と公開用の message をそのまま持つ．
 * 入力値はメッセージへ埋め込まず，対応する入力は VideoResultItem の input で示す．
 */
const videoResultErrorSchema = z.object({
  /** 公開用のエラー番号． */
  code: z.number().int(),
  /** 公開用のメッセージ．入力の URL や ID を含まない． */
  message: z.string(),
})

/**
 * 一つの入力に対応する結果を定義する．input・result・error の全キーを必須とする．
 *
 * @remarks
 * 成功時は result に動画情報を持ち，error は null とする．
 * 失敗時は result を null とし，二つの場合を error で区別する．
 *
 * - error が null：API は正常に応答したが，その動画が応答に含まれなかった．
 * - error が値を持つ：URL／ID の形式不正，または API が返した動画の項目が不正．
 *
 * result と error が同時に値を持つ組合せを，スキーマと JSON Schema の両方で表現しないため，
 * 二つのオブジェクトのユニオンとして定義する．
 */
export const videoResultItemSchema = z.union([
  z.object({
    /** 正規化前の入力文字列． */
    input: z.string(),
    /** この入力に対応する動画情報． */
    result: videoInfoSchema,
    error: z.null(),
  }),
  z.object({
    /** 正規化前の入力文字列． */
    input: z.string(),
    result: z.null(),
    /** 入力単位の失敗．API 応答に動画が含まれなかった場合は null． */
    error: videoResultErrorSchema.nullable(),
  }),
])

/**
 * `get-video-info` の成功時の出力形式．
 *
 * @remarks
 * 入力の順序・件数・重複を保った配列とする．
 * 全件が取得不可または形式不正でも，同じ規則の配列を返す．
 * 要求全体の失敗では structuredContent を返さないため，このスキーマを適用しない．
 */
export const getVideoInfoOutputSchema = z.array(videoResultItemSchema)

/** MCP の公開出力スキーマから導出する，一つの入力に対応する動画情報の型． */
export type VideoInfo = z.output<typeof videoInfoSchema>

/** MCP の公開出力スキーマから導出する，一つの入力に対応する結果の型． */
export type VideoResultItem = z.output<typeof videoResultItemSchema>
