import { z } from 'zod'

import { VIDEO_ID_REGEX } from '#src/videoId'

import {
  captionSchema,
  dateTimeSchema,
  durationSchema,
  statisticCountSchema,
  thumbnailsSchema,
} from './videoValueSchemas.ts'

/** 未提供の文字列を許容し，空文字列はそのまま保持する． */
const nullishTextSchema = z.string({ error: 'Expected a string or null' }).nullish()

/**
 * 希望言語（videos.list の hl）のタイトルと説明文．翻訳がなければ動画の既定言語の内容が入る．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#snippet.localized | snippet.localized の仕様}
 */
const localizedSchema = z
  .object(
    { title: nullishTextSchema, description: nullishTextSchema },
    { error: 'Expected a localized object or null' },
  )
  .nullish()

/**
 * 配信の状態．3 つの値だけを受理し，それ以外の値はその動画の応答不正とする．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#snippet.liveBroadcastContent | snippet.liveBroadcastContent の仕様}
 */
const liveBroadcastContentSchema = z
  .enum(['none', 'upcoming', 'live'], { error: 'Expected "none", "upcoming", "live", or null' })
  .nullish()

/** 動画の基本情報．公開日時とサムネイルは共通スキーマで変換する． */
const snippetSchema = z
  .object(
    {
      title: nullishTextSchema,
      description: nullishTextSchema,
      channelId: nullishTextSchema,
      channelTitle: nullishTextSchema,
      publishedAt: dateTimeSchema,
      thumbnails: thumbnailsSchema,
      localized: localizedSchema,
      tags: z
        .array(z.string({ error: 'Expected a string' }), { error: 'Expected an array or null' })
        .nullish(),
      defaultLanguage: nullishTextSchema,
      defaultAudioLanguage: nullishTextSchema,
      liveBroadcastContent: liveBroadcastContentSchema,
    },
    { error: 'Expected a snippet object or null' },
  )
  .nullish()

/** 動画時間と字幕の有無．duration は総秒数へ，caption は真偽値へ，共通スキーマで変換する． */
const contentDetailsSchema = z
  .object(
    { duration: durationSchema, caption: captionSchema },
    { error: 'Expected a contentDetails object or null' },
  )
  .nullish()

/** 統計値．各値は共通スキーマで 10 進数字の文字列を検証し，欠損と null を許容する． */
const statisticsSchema = z
  .object(
    {
      viewCount: statisticCountSchema.nullish(),
      likeCount: statisticCountSchema.nullish(),
      commentCount: statisticCountSchema.nullish(),
    },
    { error: 'Expected a statistics object or null' },
  )
  .nullish()

/** 配信の日時．各日時は共通スキーマで UTC の文字列へ変換する．配信ではない動画では API が返さない． */
const liveStreamingDetailsSchema = z
  .object(
    {
      scheduledStartTime: dateTimeSchema,
      actualStartTime: dateTimeSchema,
      actualEndTime: dateTimeSchema,
    },
    { error: 'Expected a liveStreamingDetails object or null' },
  )
  .nullish()

/**
 * 動画要素の ID 以外の項目を検証する．
 *
 * @remarks
 * 1 件の想定外の値で他の動画の結果を失わないよう，動画ごとに safeParse する．
 * 任意オブジェクト・任意値の欠損と null は許容し，存在する不正値は拒否する．
 * z.object に定義していないキーは取り除く．入力を書き換えない．
 */
export const videoDetailsSchema = z.object({
  snippet: snippetSchema,
  contentDetails: contentDetailsSchema,
  statistics: statisticsSchema,
  liveStreamingDetails: liveStreamingDetailsSchema,
})

/** 入力との対応付けに必要な ID だけを検証する動画要素．他の項目は検証せずに残す． */
const videoItemSchema = z.looseObject(
  {
    id: z
      .string({ error: 'Expected an 11-character video ID' })
      .regex(VIDEO_ID_REGEX, { error: 'Expected an 11-character video ID' }),
  },
  { error: 'Expected a video object' },
)

/**
 * 複数動画の API 応答の形と，各要素の ID を検証する．
 *
 * @remarks
 * items は必須とし，空配列を正常として受け付ける．
 * ID が不正な要素は入力と対応付けられないため，応答全体の不正として扱う．
 * ID 以外の項目は videoDetailsSchema が動画ごとに検証する．
 * 要求 ID との照合は parseVideosResponse が担当する．
 */
export const videosResponseSchema = z.object(
  { items: z.array(videoItemSchema, { error: 'Expected an array' }) },
  { error: 'Expected a response object' },
)
