import type { youtube_v3 } from '@googleapis/youtube'

import type { VideosRequest } from './types.ts'

/**
 * 取得条件を，YouTube SDK の videos.list パラメーターへ変換する．
 *
 * @remarks
 * ID の形式検証・重複除去は行わない．
 * 通信・ログ出力は行わず，ID 配列を変更しない．
 * part は取得条件によらず，動画情報に使う snippet・contentDetails・statistics・liveStreamingDetails の 4 つとする．
 * videos.list の利用枠は，part の数によらず 1 回 1 単位である．
 * language が undefined の場合は，hl のキーを省略する．
 *
 * @param videosRequest - 正規化・重複除去済みの動画 ID と希望言語を持つ取得条件．
 * @returns SDK へ渡す id と part．希望言語がある場合は hl も含む．
 * @throws 動画 ID の配列が空の場合，RangeError を投げる．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos/list | videos.list のパラメーター}
 */
export const createVideosListParams = ({
  videoIds,
  language,
}: VideosRequest): youtube_v3.Params$Resource$Videos$List => {
  if (videoIds.length === 0) {
    throw new RangeError('At least one video ID is required')
  }

  return {
    id: [...videoIds],
    part: ['snippet', 'contentDetails', 'statistics', 'liveStreamingDetails'],
    ...(language === undefined ? {} : { hl: language }),
  }
}
