/** WebVTT の表示区間 1 件を本文変換した結果．時刻の単位は動画の先頭からの秒． */
export type TranscriptSegment =
  | {
      readonly startSeconds: number
      readonly endSeconds: number
      readonly text: string
      readonly error?: never
    }
  | {
      readonly startSeconds: number | null
      readonly endSeconds: number | null
      readonly text: string | null
      readonly error: { readonly message: string }
    }
