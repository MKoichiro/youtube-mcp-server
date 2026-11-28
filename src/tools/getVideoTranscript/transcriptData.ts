import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

/** Required video and subtitle metadata shared by the stored transcript and every page. */
export type TranscriptMetadata = {
  /** Normalized video ID. */
  readonly videoId: string
  /** Normalized language of the selected track, or null when unknown. */
  readonly language: string | null
  /** Manual for uploader-provided subtitles and automatic for generated subtitles. */
  readonly subtitleType: 'manual' | 'automatic'
}

/**
 * Complete transcript stored for one retrieval before pagination.
 *
 * @remarks
 * The store separately tracks its ID, last use, and byte size. The readonly fields alone do not copy
 * or freeze the data.
 */
export type TranscriptData = TranscriptMetadata & {
  /**
   * Segments in conversion order, including per-segment errors. Empty for a transcript with no
   * segments.
   */
  readonly segments: readonly TranscriptSegment[]
}
