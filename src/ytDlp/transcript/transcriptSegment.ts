/** One WebVTT cue converted into transcript text, with timestamps in seconds from the start of the video. */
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
