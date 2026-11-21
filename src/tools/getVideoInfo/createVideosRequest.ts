import type { VideosRequest } from '#src/youtubeDataApi/videoInfo/types'

import type { ResolvedVideoOptions } from './resolveVideoOptions.ts'

/**
 * 動画 ID と入力ごとの確定済み設定から，一回の API 取得に使う VideosRequest を作る．
 *
 * @remarks
 * 説明文の文字数上限が 0 以外の入力があれば includeDescription を true にする．
 * tags が true の入力があれば includeTags を true にする．文字数制限の適用は取得後に行う．
 * language は指定された値をそのまま使い，undefined の場合はキーを省略する．
 * 個別設定・共通設定の継承は行わず，resolveVideoOptions が確定した設定を受け取る．
 *
 * 同じ動画への複数の入力が異なる設定を持てるため，二つの配列の件数は一致するとは限らない．
 * この関数では ID の形式検証・重複除去を行わず，空の ID 配列もそのまま保持する．
 * ID 配列をコピーし，入力を変更しない．通信・ログ出力は行わない．
 *
 * @param videoIds - 正規化・重複除去済みの取得対象動画 ID．
 * @param resolvedOptions - 取得対象の入力ごとの確定済み設定．同じ動画への入力も省略せず渡す．
 * @param language - 共通設定の希望言語．省略時は VideosRequest に language を含めない．
 * @returns 動画 ID と言語・説明文・タグの取得条件を持つリクエスト．
 */
export const createVideosRequest = (
  videoIds: readonly string[],
  resolvedOptions: readonly ResolvedVideoOptions[],
  language?: string,
): VideosRequest => ({
  videoIds: [...videoIds],
  ...(language === undefined ? {} : { language }),
  includeDescription: resolvedOptions.some(({ descriptionMaxChars }) => descriptionMaxChars !== 0),
  includeTags: resolvedOptions.some(({ tags }) => tags),
})
