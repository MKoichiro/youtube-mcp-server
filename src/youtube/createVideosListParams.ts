import type { youtube_v3 } from '@googleapis/youtube'

/**
 * 動画 ID を，YouTube SDK の videos.list パラメーターへ変換する．
 *
 * @remarks
 * ID の形式検証・重複除去は行わない．
 * 通信・ログ出力は行わず，ID 配列を変更しない．
 *
 * @param videoIds - 正規化・重複除去済みの動画 ID．
 * @returns SDK へ渡す id と part．
 * @throws 動画 ID の配列が空の場合，RangeError を投げる．
 */
export const createVideosListParams = (
  videoIds: readonly string[],
): youtube_v3.Params$Resource$Videos$List => {
  if (videoIds.length === 0) {
    throw new RangeError('At least one video ID is required')
  }

  return {
    id: [...videoIds],
    part: ['snippet', 'contentDetails'],
  }
}
