import { truncateText } from '#lib/text/truncateText'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'

import type { ResolvedVideoOptions } from './resolveVideoOptions.ts'
import type { VideoInfo } from './schema/structuredContentSchema.ts'

/**
 * 説明文の文字数上限から，公開する説明文と短縮の有無を決める．
 *
 * @param description - 短縮していない説明文．取得できない場合は null．
 * @param maxChars - 確定済みの上限．0 は省略，-1 は全文，正数は指定文字数までを表す．
 * @returns 公開結果へ展開する項目．上限 0 ならどちらのキーも持たない．
 */
const projectDescription = (
  description: string | null,
  maxChars: number,
): Pick<VideoInfo, 'description' | 'descriptionTruncated'> => {
  if (maxChars === 0) {
    return {}
  }
  if (description === null || maxChars === -1) {
    return { description, descriptionTruncated: false }
  }

  const { text, truncated } = truncateText(description, maxChars)
  return { description: text, descriptionTruncated: truncated }
}

/**
 * 動画 1 本分の内部情報へ一つの入力の設定を適用し，公開する動画情報を作る．
 *
 * @remarks
 * 公開する項目は一つずつ指定する．VideoMetadata に項目が増えても，ここに追加するまで公開結果へ含めない．
 * 説明文は descriptionMaxChars に従い，省略・全文・切り詰めのいずれかにする．
 * 説明文が null の場合と全文指定の場合は，短縮していないので descriptionTruncated を false にする．
 * タグは options.tags が true の入力だけに含める．
 * 取得日時は同じ取得の各結果で共有するため，呼び出し元から受け取る．
 * その他の項目の値は変更しない．
 *
 * 同じ動画への複数の入力が同じ metadata を渡すため，入力を変更しない．
 * 配列と入れ子のオブジェクトはコピーし，結果同士で可変の参照を共有しない．
 * 通信・ログ出力は行わない．
 *
 * @param metadata - parseVideosResponse が返した，動画 1 本分の情報．
 * @param options - resolveVideoOptions が確定した，一つの入力の設定．
 * @param retrievedAt - API の応答を取得した日時を表す UTC の ISO 8601 文字列．
 * @returns 一つの入力に対応する，公開する動画情報．
 */
export const projectVideoInfo = (
  metadata: VideoMetadata,
  options: ResolvedVideoOptions,
  retrievedAt: string,
): VideoInfo => ({
  videoId: metadata.videoId,
  title: metadata.title,
  channelId: metadata.channelId,
  channelTitle: metadata.channelTitle,
  publishedAt: metadata.publishedAt,
  durationSeconds: metadata.durationSeconds,
  thumbnails: metadata.thumbnails.map((thumbnail) => ({ ...thumbnail })),
  normalizedVideoUrl: metadata.normalizedVideoUrl,
  statistics: { ...metadata.statistics },
  hasManualCaptions: metadata.hasManualCaptions,
  defaultLanguage: metadata.defaultLanguage,
  defaultAudioLanguage: metadata.defaultAudioLanguage,
  liveStatus: metadata.liveStatus,
  liveStreamingDetails: { ...metadata.liveStreamingDetails },
  ...projectDescription(metadata.description, options.descriptionMaxChars),
  ...(options.tags ? { tags: [...metadata.tags] } : {}),
  retrievedAt,
})
