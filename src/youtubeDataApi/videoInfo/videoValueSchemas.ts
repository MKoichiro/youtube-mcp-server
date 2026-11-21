import { z } from 'zod'

/**
 * 日時の文字列を検証し，UTC の ISO 8601 文字列へ変換する．
 *
 * @remarks
 * 数値や Date オブジェクトは受理せず，文字列だけを new Date に渡す．
 * Z または ±HH:MM の時差を持つ ISO 8601 日時だけを受理し，存在しない日付は拒否する．
 * null・undefined は変換せず保持し，動画情報の組み立て時に null へそろえる．
 */
export const dateTimeSchema = z
  .string({ error: 'Expected a string or null' })
  // Date による日付の補正や，実行環境のタイムゾーンでの解釈を防ぐ．
  .pipe(z.iso.datetime({ offset: true, error: 'Expected a valid date string' }))
  // 形式を検証した日時だけを UTC の ISO 8601 文字列へ変換する．
  .transform((value) => new Date(value).toISOString())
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
const thumbnailSchema = z.object(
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
 * 各候補は空でない url を必須とし，width・height の欠損・null は null にそろえる．
 * 寸法は非負の安全な整数を受け付け，URL の構文や到達可能性は検証しない．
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

/** 日・時間・分・秒を非負整数で指定する期間表現の形式． */
const ISO_8601_DURATION_REGEX =
  /^P(?=\d|T\d)(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

/**
 * 期間表現を検証し，非負の安全な整数である総秒数へ変換する．
 *
 * @remarks
 * 日・時間・分・秒を非負整数で指定する形式を受け付ける．
 * P・PT だけの入力や，P1DT のように T の後ろが空の入力は拒否する．
 * 年・月・週，小数，符号，小文字，空白は受理しない．
 * 分・秒を 59 以下に制限せず，PT1M30S は 90 秒，PT90M は 5400 秒へ変換する．
 * null・undefined は未提供として保持する．空文字列は形式不正とする．
 *
 * 形式に合わない場合は，変換処理で説明を登録して終了する．
 * 形式が正しい場合だけ，換算結果を後続の整数スキーマで検証する．
 * 形式不正と範囲不正の違いは，個別のエラーメッセージに残る．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#contentDetails.duration | contentDetails.duration の形式}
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

/** YouTube API の統計値の上限．統計値は uint64 の値を 10 進数字の文字列で表す． */
const UINT64_MAX = 18_446_744_073_709_551_615n

/**
 * 統計値（再生数・高評価数・コメント数）の 10 進数字文字列を検証する．
 *
 * @remarks
 * 値を数値へ変換せず，入力と同じ文字列を返す．9007199254740993 のような安全な整数を超える値も丸めない．
 * 空でない ASCII 数字だけを受理し，符号・小数点・空白・数値型は拒否する．先頭の 0 は受理する．
 * 数字だけであることを確認した後で，BigInt により uint64 の上限以下かを検証する．
 * null・undefined は受理しない．欠損の扱いは，このスキーマを使う側で指定する．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#statistics | statistics の仕様}
 * @see {@link https://developers.google.com/discovery/v1/type-format | uint64 の JSON 表現}
 */
export const statisticCountSchema = z
  .string({ error: 'Expected a string' })
  .regex(/^[0-9]+$/, { error: 'Expected a non-negative decimal integer string' })
  // 数字以外の文字列を BigInt に渡すと例外になるため，数字の検証に成功した場合だけ範囲を検証する．
  .pipe(
    z.string().refine((value) => BigInt(value) <= UINT64_MAX, {
      error: 'Expected a value within the unsigned 64-bit integer range',
    }),
  )

/**
 * 字幕の有無を表す文字列を検証し，真偽値へ変換する．
 *
 * @remarks
 * YouTube API は contentDetails.caption を "true" または "false" の文字列で返す．
 * この 2 つの文字列だけを受理し，真偽値・大文字を含む文字列・空文字列は拒否する．
 * true は自動生成以外の字幕があることを表し，自動生成字幕だけの動画は false になる．
 * null・undefined は未提供として保持する．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#contentDetails.caption | contentDetails.caption の仕様}
 */
export const captionSchema = z
  .enum(['true', 'false'], { error: 'Expected "true", "false", or null' })
  .transform((value) => value === 'true')
  .nullish()
