import type { AppError } from '#src/errors/index'
import type { Result } from '#src/result/index'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'

import { projectVideoInfo } from './projectVideoInfo.ts'
import type { ResolvedVideoOptions } from './resolveVideoOptions.ts'
import type { VideoResultItem } from './schema/structuredContentSchema.ts'

/** 動画 ID の正規化と設定の確定を終えた，一つの入力． */
export type NormalizedVideoInput = {
  /** 正規化前の入力文字列． */
  readonly input: string
  /** 動画 ID の正規化結果．形式不正の入力は失敗を持つ． */
  readonly normalizedIdResult: Result<string>
  /** この入力に適用する，確定済みの設定． */
  readonly options: ResolvedVideoOptions
}

/** 入力単位の失敗を，公開用の番号とメッセージだけを持つ結果の要素へ変換する． */
const createFailedItem = (input: string, { code, message }: AppError): VideoResultItem => ({
  input,
  result: null,
  error: { code, message },
})

/**
 * 正規化済みの入力と取得結果から，入力ごとの結果の配列を組み立てる．
 *
 * @remarks
 * 元の入力の順序・件数・重複を保ち，API 応答の順序に依存しない．
 * 形式不正の入力と項目が不正な動画は，公開用の番号とメッセージを error に持つ要素にする．
 * API 応答に含まれない動画は，入力単位の失敗と区別して result と error を null にする．
 * 正常な動画は，入力ごとの設定を適用した projectVideoInfo の結果を result に持つ要素にする．
 *
 * 全件が形式不正なら，videoResults は空で retrievedAt は使われない．
 * 入力を変更せず，通信・ログ出力は行わない．
 *
 * @param inputs - 元の入力の順序を保った，正規化済みの入力．
 * @param videoResults - 動画 ID ごとの取得結果．API 応答に含まれない動画は持たない．
 * @param retrievedAt - API の応答を取得した日時を表す UTC の ISO 8601 文字列．
 * @returns 入力と同じ順序・件数の結果の配列．
 */
export const buildVideoResultItems = (
  inputs: readonly NormalizedVideoInput[],
  videoResults: ReadonlyMap<string, Result<VideoMetadata>>,
  retrievedAt: string,
): VideoResultItem[] =>
  inputs.map(({ input, normalizedIdResult, options }) => {
    if (!normalizedIdResult.ok) {
      return createFailedItem(input, normalizedIdResult.error)
    }

    // API が返さなかった動画は，入力単位の失敗と区別して error を null にする．
    const videoResult = videoResults.get(normalizedIdResult.data)
    if (videoResult === undefined) {
      return { input, result: null, error: null }
    } else if (!videoResult.ok) {
      return createFailedItem(input, videoResult.error)
    }

    return {
      input,
      // API から取得した動画情報を，指定オプションに従って整形．
      result: projectVideoInfo(videoResult.data, options, retrievedAt),
      error: null,
    }
  })
