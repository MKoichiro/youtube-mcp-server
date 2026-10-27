import { youtube, type youtube_v3 } from '@googleapis/youtube'

/**
 * 設定確認済みの API キーから，共有する YouTube クライアントを生成する．
 *
 * @param apiKey - 起動処理で空値の検査と前後の空白除去を済ませた API キー．
 * @returns API 呼び出しに使うクライアント．この関数では通信しない．
 */
export const createYoutubeClient = (apiKey: string): youtube_v3.Youtube =>
  youtube({ version: 'v3', auth: apiKey })
