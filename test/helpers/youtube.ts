import { createVideoUrl } from './youtube/videoUrls.ts'
import { createApiThumbnails } from './youtube/api/thumbnails.ts'

/** 引数・戻り値の異なる補助関数を受け入れるための検査用の型． */
type HelperFunction = (...args: never[]) => unknown

/** 関数，または補助関数のグループから構成されるオブジェクト． */
type HelperGroup = {
  [name: string]: HelperFunction | HelperGroup
}

/**
 * テストで使用する YouTube 関連の補助関数．
 *
 * @remarks
 * YTH は YouTube Test Helpers の意．
 * 各関数の実装を集約し，用途ごとに公開する．
 */
export const YTH = {
  /**
   * 正常系の入力に使う HTTPS の YouTube 動画 URL を生成する．
   *
   * @see {@link createVideoUrl}
   */
  VIDEO_URL: createVideoUrl,

  /**
   * YouTube Data API の応答に使うテストデータの生成関数群．
   *
   * @remarks
   * 外部通信は行わず，API 応答を模擬するデータを生成する．
   */
  API: {
    /**
     * サムネイル候補を新規作成する．
     *
     * @see {@link createApiThumbnails}
     */
    THUMBNAILS: createApiThumbnails,
  },
} satisfies HelperGroup
