import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

import type { TranscriptMetadata } from './transcriptData.ts'

/**
 * Complete segment or fragment of a longer segment. Complete segments omit partial.
 *
 * @remarks
 * Every fragment, including the final one, sets partial to true, carries string text, and preserves
 * the original timing and error.
 */
export type TranscriptPageSegment =
  | (TranscriptSegment & { readonly partial?: never })
  | (TranscriptSegment & { readonly text: string; readonly partial: true })

/** One public transcript page with all metadata and pagination fields present. */
export type TranscriptPage = TranscriptMetadata & {
  /** Segments or fragments in original segment and text order. */
  readonly segments: readonly TranscriptPageSegment[]
  /** Pass this cursor unchanged for the next page. Null on the final page. */
  readonly nextCursor: string | null
}
