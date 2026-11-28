/**
 * Position in the full transcript at which page generation starts. Bounds and grapheme boundaries
 * are checked against the stored result after decoding.
 */
export type TranscriptPosition = {
  /** Zero-based, nonnegative safe integer index into the original segments. */
  readonly segmentIndex: number
  /** Nonnegative safe integer UTF-16 offset at the beginning of a grapheme in the segment text. */
  readonly textOffset: number
}

/**
 * Required fields of an unsigned, unencrypted transcript cursor. The JSON is encoded as base64url
 * for clients.
 *
 * @remarks
 * Continuation requests validate the referenced transcript and position.
 */
export type TranscriptCursorPayload = {
  /** Cursor format version. */
  readonly version: 1
  /** UUID v4 issued by randomUUID for this stored retrieval. */
  readonly transcriptId: string
  /** Start position of the next page. */
  readonly position: TranscriptPosition
}
