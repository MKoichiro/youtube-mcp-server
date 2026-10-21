import { z } from 'zod'
import { YC } from './constants.ts'
import type { VideoInfo } from './types.ts'

/** キー欠損・undefined・null を許容する文字列．空文字列は保持し，自動変換しない． */
const nullableTextSchema = z.string({ error: 'Expected a string or null' }).nullish()

/**
 * 公開日時の文字列を検証し，UTC の ISO 8601 文字列へ変換する．
 *
 * @remarks
 * 数値や Date オブジェクトは受理せず，文字列だけを new Date に渡す．
 * 入力形式は ISO 8601 だけに限定せず，new Date が解釈できる文字列を受理する．
 * null・undefined は変換せず保持し，動画情報の組み立て時に null へそろえる．
 */
const publishedAtSchema = z
  .string({ error: 'Expected a string or null' })
  // Date オブジェクトに変換して有効性を検証する．
  .transform((value) => new Date(value))
  .pipe(z.date({ error: 'Expected a valid date string' }))
  // 有効性を確認した Date オブジェクトを ISO 8601 文字列に変換する．
  .transform((value) => value.toISOString())
  .nullish()

/**
 * 寸法を検証し，キー欠損・undefined・null は null にそろえる．
 *
 * @remarks
 * 0 を含む非負の安全な整数を受理する．文字列から数値への自動変換は行わない．
 * 検証を個別に記述することで，例えば -0.5 には整数・非負の両方の問題を報告する．
 * 欠損補完をここで行うため，サムネイル全体を組み直す transform は不要になる．
 */
const dimensionSchema = z
  .number({ error: 'Expected a finite number' })
  .refine(Number.isInteger, { error: 'Expected an integer' })
  .min(Number.MIN_SAFE_INTEGER, { error: 'Expected a value within the safe integer range' })
  .max(Number.MAX_SAFE_INTEGER, { error: 'Expected a value within the safe integer range' })
  .nonnegative({ error: 'Expected a non-negative value' })
  .nullish()
  .transform((value) => value ?? null)

/**
 * サムネイル 1 件を検証する．成功値には url・width・height の全キーがそろう．
 *
 * @remarks
 * URL は空でない文字列として検証する．URL 構文や到達可能性は検証しない．
 * 空白だけの文字列や相対パスも受理し，trim は行わない．
 * z.object に定義していないキーは，成功値から取り除かれる．
 */
export const thumbnailSchema = z.object(
  {
    /** 空でない URL 文字列．URL の構文や到達可能性までは検証しない． */
    url: z.string({ error: 'Expected a string' }).min(1, { error: 'Expected a non-empty string' }),
    /** 幅（ピクセル）を表す非負の安全な整数．取得できない場合は null． */
    width: dimensionSchema,
    /** 高さ（ピクセル）を表す非負の安全な整数．取得できない場合は null． */
    height: dimensionSchema,
  },
  { error: 'Expected a thumbnail object' },
)

/**
 * サムネイル候補のオブジェクトを検証し，候補配列へ変換する．
 *
 * @remarks
 * 一覧全体の null・undefined・空オブジェクトは [] にする．
 * 各候補の null は許容せず，1 件でも不正なら一覧全体を失敗とする．
 * 候補名は取り除き，Object.values の列挙順を保持する．
 */
export const thumbnailsSchema = z
  .custom<Record<string, unknown>>(
    // 型引数だけでは検証にならないため，Object.values の前に実際の型を確認する．
    (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
    { error: 'Expected an object' },
  )
  .nullish()
  .transform((value) => Object.values(value ?? {}))
  // 配列化してから各候補を検証する．相対パスは [0, 'width'] などになる．
  .pipe(z.array(thumbnailSchema))

/**
 * 日・時間・分・秒を非負整数で指定する期間表現．
 *
 * P・PT だけの入力や，P1DT のように T の後ろが空の入力は拒否する．
 * 年・月・週，小数，符号，小文字，空白は受理しない．
 * 分・秒を 59 以下に制限せず，PT90M や PT90S も受理する．
 */
const ISO_8601_DURATION_REGEX =
  /^P(?=\d|T\d)(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

/**
 * 期間表現を検証し，非負の安全な整数である総秒数へ変換する．
 *
 * @remarks
 * 型検証・形式検証・換算値の範囲検証を，一つのスキーマに接続する．
 * null・undefined は未提供として保持する．空文字列は形式不正とする．
 *
 * 形式に合わない場合は，変換処理で説明を登録して終了する．
 * 形式が正しい場合だけ，換算結果を後続の整数スキーマで検証する．
 * 形式不正と範囲不正の違いは，個別のエラーメッセージに残る．
 */
export const durationSchema = z
  .string({ error: 'Expected a string or null' })
  .transform((durationIso, ctx) => {
    const matches = durationIso.match(ISO_8601_DURATION_REGEX)

    if (matches === null) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
      })

      // 問題を登録して変換を終了する．後続の範囲検証には進まない．
      return z.NEVER
    }

    const [, days, hours, minutes, seconds] = matches
    return (
      Number(days ?? 0) * (24 * 60 * 60) +
      Number(hours ?? 0) * (60 * 60) +
      Number(minutes ?? 0) * 60 +
      Number(seconds ?? 0)
    )
  })
  // z.int は，整数であることに加え，安全な整数の範囲も検証する．
  // 巨大な桁数から生じる Infinity も，ここで拒否する．
  .pipe(
    z
      .int({ error: 'Expected total seconds to be a safe integer' })
      .nonnegative({ error: 'Expected non-negative total seconds' }),
  )
  .nullish()

/**
 * snippet の項目を検証し，公開日時とサムネイルを変換する．
 *
 * @remarks
 * thumbnails に部品スキーマを直接組み込む．
 * parseVideoInfo からサムネイルだけを別途 safeParse する必要はない．
 * snippet 自体と任意項目の欠損・undefined・null は許容する．
 */
export const youtubeSnippetSchema = z
  .object(
    {
      title: nullableTextSchema,
      channelId: nullableTextSchema,
      channelTitle: nullableTextSchema,
      description: nullableTextSchema,
      publishedAt: publishedAtSchema,
      thumbnails: thumbnailsSchema,
    },
    { error: 'Expected a snippet object or null' },
  )
  .nullish()

/** contentDetails を検証し，duration の期間文字列を総秒数へ変換する． */
export const youtubeContentDetailsSchema = z
  .object({ duration: durationSchema }, { error: 'Expected a contentDetails object or null' })
  .nullish()

/**
 * 動画要素を検証し，内部で使う動画情報へ変換する．
 *
 * @remarks
 * snippet・contentDetails に部品スキーマを直接組み込む．
 * 子スキーマの検証がすべて成功した場合だけ，最後の transform を実行する．
 * 入力を書き換えず，全フィールドを持つ新しいオブジェクトを作る．
 */
export const youtubeVideoItemSchema = z
  .object(
    {
      id: z
        .string({ error: 'Expected an 11-character video ID' })
        .regex(YC.VIDEO_ID_REGEX, { error: 'Expected an 11-character video ID' }),
      snippet: youtubeSnippetSchema,
      contentDetails: youtubeContentDetailsSchema,
    },
    { error: 'Expected a video object' },
  )
  .transform((item): VideoInfo => ({
    /** 検証済みの 11 文字の動画 ID． */
    videoId: item.id,
    /** 動画タイトル．取得できない場合は null． */
    title: item.snippet?.title ?? null,
    /** 投稿元チャンネルの ID．取得できない場合は null． */
    channelId: item.snippet?.channelId ?? null,
    /** 投稿元チャンネルの表示名．取得できない場合は null． */
    channelTitle: item.snippet?.channelTitle ?? null,
    /** 短縮していない説明文．取得できない場合は null． */
    description: item.snippet?.description ?? null,
    /** 公開日時を表す UTC の ISO 8601 文字列．取得できない場合は null． */
    publishedDate: item.snippet?.publishedAt ?? null,
    // duration は部品スキーマで既に数値へ変換されている．
    // ?? を使い，空文字列のテキストと 0 秒を欠損扱いにしない．
    /** 動画時間の総秒数を表す非負の安全な整数．取得できない場合は null． */
    durationSeconds: item.contentDetails?.duration ?? null,
    // snippet 自体が未提供なら thumbnailsSchema は実行されないため，ここで補完する．
    /** サムネイル候補の一覧．候補がない場合は空配列． */
    thumbnails: item.snippet?.thumbnails ?? [],
    /** 動画 ID から組み立てた https://www.youtube.com/watch?v=... 形式の URL． */
    normalizedVideoUrl: `https://www.youtube.com/watch?v=${item.id}`,
  }))

/**
 * YouTube API のレスポンス全体を検証し，動画情報または null を返す．
 *
 * @remarks
 * items が 0 件の応答も，API の正常な応答として受理する．
 * この場合の null を parseVideoInfo が VIDEO_UNAVAILABLE に分類する．
 * 2 件以上は応答不正とする．
 *
 * 各項目の問題のパスは，このスキーマの入力を起点に Zod が組み立てる．
 * 親オブジェクトの型が不正なら，その内部の項目までは検証できない．
 * 同じオブジェクトの独立した別項目は，検証して問題を報告できる．
 */
export const youtubeResponseSchema = z
  .object(
    {
      items: z
        .array(youtubeVideoItemSchema, { error: 'Expected an array' })
        .max(1, { error: 'Expected at most one video' }),
    },
    { error: 'Expected a response object' },
  )
  .transform(({ items }) => items[0] ?? null)
