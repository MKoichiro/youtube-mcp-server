/**
 * YouTube の入力検証と応答解析で共通利用する定数．
 *
 * @remarks
 * `YC` は YouTube Constants の略．
 */
export const YC = {
  /**
   * 入力と API 応答の動画 ID に適用する正規表現．
   *
   * @remarks
   * ASCII 英数字，ハイフン，アンダースコアからなる 11 文字を受け付ける．
   * 動画の実在・公開状態は確認しない．
   *
   * @see {@link https://developers.google.com/google-ads/api/docs/account-management/linking-youtube | 動画 ID の長さの根拠}
   * @see {@link https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_video.py | 許容文字の参考実装（YouTube の公式仕様ではない）}
   */
  VIDEO_ID_REGEX: /^[a-zA-Z0-9_-]{11}$/,
} as const
