import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { singleVideoResponseSchema } from './singleVideoResponseSchema.ts'
import type { VideoInfo } from './types.ts'

/**
 * 未検証の YouTube API レスポンスを，動画情報または分類済みの失敗へ変換する．
 *
 * @remarks
 * 検証と値変換は，全体スキーマの safeParse を 1 回呼び出して行う．
 * この関数は，その結果をアプリケーションの Result に変換する．
 *
 * 検証失敗は YOUTUBE_RESPONSE_INVALID にまとめ，
 * Zod が報告した全問題の位置と説明を params.details に保持する．
 * formatValidationIssues が，全体スキーマから得たパスを $ 起点の表記へ変換する．
 * 入力値や Zod のエラーオブジェクト全体を params・cause にコピーしない．
 *
 * items が空の場合は応答自体の不正ではなく，VIDEO_UNAVAILABLE とする．
 *
 * @param data - JSON として読み取った，未検証の YouTube API レスポンス．
 * @returns 正規化した動画情報，または分類済みの失敗．
 * @throws getter などから発生した想定外の例外をそのまま伝える．
 */
export const parseVideoInfo = (data: unknown): Result<VideoInfo> => {
  const result = singleVideoResponseSchema.safeParse(data)

  if (!result.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(result.error) },
    })
  }

  // API 応答としては正しいが，要求した動画の情報が返っていない場合．
  if (result.data === null) {
    return failure(EN.VIDEO_UNAVAILABLE)
  }

  return success(result.data)
}
