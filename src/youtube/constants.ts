/**
 * YouTube 関連処理で共通利用する定数．
 *
 * @remarks
 * YC は YouTube Constants の意．
 */
export const YC = {
  /**
   * このアプリで受け入れる動画 ID の形式．
   *
   * @remarks
   * 半角英数字，ハイフン，アンダースコアからなる 11 文字．
   * 動画の実在・公開状態は確認しない．
   *
   * 長さ（11 文字）の根拠：
   * @see https://developers.google.com/google-ads/api/docs/account-management/linking-youtube
   * 許容文字の参考実装（YouTube の公式仕様ではない）：
   * @see https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_video.py
   */
  VIDEO_ID_REGEX: /^[a-zA-Z0-9_-]{11}$/,
} as const
