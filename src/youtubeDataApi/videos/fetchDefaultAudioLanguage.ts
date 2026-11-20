import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/**
 * 動画 ID を 1 件指定した videos.list の部分応答．items は必須で，空配列も受け付ける．
 *
 * @example
 * ```json
 * {"items":[{"id":"01234567890","snippet":{"defaultAudioLanguage":"en-US"}}]}
 * ```
 */
const audioLanguageResponseSchema = (videoId: string) =>
  z.object({
    items: z
      .array(
        z.object({
          id: z.literal(videoId, { error: 'Expected the requested video ID' }),
          snippet: z.object({ defaultAudioLanguage: z.string().trim().nullish() }).nullish(),
        }),
      )
      .max(1, { error: 'Expected at most one video' }),
  })

/**
 * 字幕の言語選択に使う，動画 1 本の既定音声言語を照会する．
 *
 * @param videoId - 字幕一覧を取得した，正規化済みの動画 ID．
 * @param youtubeClient - API キーを設定済みの共有 YouTube クライアント．
 * @param signal - 字幕取得の要求全体に使う中止・期限のシグナル．
 * @returns 成功時は音声言語．対象動画または音声言語が未提供の場合と，値が空白だけの場合は null．
 * 通信の失敗は元のエラーを返し，応答の構造や動画 ID が不正なら YOUTUBE_RESPONSE_INVALID を返す．
 * @throws 要求の中止を確認した場合，signal.reason で Promise が拒否される．
 */
export const fetchDefaultAudioLanguage = async (
  videoId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<string | null>> => {
  const params = {
    id: [videoId],
    part: ['id', 'snippet'],
    fields: 'items(id,snippet/defaultAudioLanguage)',
  }
  const response = await requestYoutubeApi(
    (options) => youtubeClient.videos.list(params, options),
    signal,
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }

  const parsed = audioLanguageResponseSchema(videoId).safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  return success(parsed.data.items[0]?.snippet?.defaultAudioLanguage || null)
}
