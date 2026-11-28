import { z } from 'zod'

import type { TranscriptCursorPayload } from './transcriptCursor.ts'

/** Maximum length of the ASCII cursor. */
export const MAX_TRANSCRIPT_CURSOR_LENGTH = 256

/**
 * Validates the cursor and its position, rejecting missing or unknown fields at either level.
 *
 * @example
 * ```ts
 * cursorPayloadSchema.parse({
 *   version: 1, transcriptId: '123e4567-e89b-42d3-a456-426614174000',
 *   position: { segmentIndex: 1, textOffset: 0 },
 * })
 * ```
 */
const cursorPayloadSchema: z.ZodType<TranscriptCursorPayload> = z.strictObject({
  version: z.literal(1),
  transcriptId: z.uuid({ version: 'v4' }),
  position: z.strictObject({
    segmentIndex: z.int().nonnegative(),
    textOffset: z.int().nonnegative(),
  }),
})

/**
 * Serializes a validated cursor using a fixed key order.
 *
 * @param payload - Validated cursor fields.
 * @returns The canonical base64url string without padding.
 */
const serializeTranscriptCursor = (payload: TranscriptCursorPayload): string => {
  const data: TranscriptCursorPayload = {
    version: payload.version,
    transcriptId: payload.transcriptId,
    position: {
      segmentIndex: payload.position.segmentIndex,
      textOffset: payload.position.textOffset,
    },
  }

  return Buffer.from(JSON.stringify(data), 'utf8').toString('base64url')
}

/**
 * Encodes the stored retrieval ID and resume position in a canonical cursor.
 *
 * @remarks
 * Encoding validates the fields. Transcript existence and grapheme boundaries are checked when
 * reading the continuation.
 *
 * @param payload - Cursor version, retrieval ID, and resume position.
 * @returns The base64url cursor without padding.
 * @throws A ZodError if the version, UUID, position, or object shape is invalid.
 */
export const encodeTranscriptCursor = (payload: TranscriptCursorPayload): string =>
  serializeTranscriptCursor(cursorPayloadSchema.parse(payload))

/**
 * Decodes a canonical transcript cursor and validates its structure.
 *
 * @remarks
 * The stored transcript and offset bounds are checked separately. Invalid base64url, altered JSON key order,
 * and invalid fields fail decoding.
 *
 * @param cursor - Cursor string supplied by the client.
 * @returns Validated fields, or null for an invalid cursor or a different encoding of the same fields.
 */
export const decodeTranscriptCursor = (cursor: string): TranscriptCursorPayload | null => {
  if (
    cursor.length === 0 ||
    cursor.length > MAX_TRANSCRIPT_CURSOR_LENGTH ||
    /[^A-Za-z0-9_-]/.test(cursor)
  ) {
    return null
  }

  let data: unknown
  try {
    data = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  const result = cursorPayloadSchema.safeParse(data)
  if (!result.success) {
    return null
  }

  // Buffer decoding accepts extra bits and alternative representations.
  // Re-encode the fields to require the exact representation emitted by the encoder.
  if (serializeTranscriptCursor(result.data) !== cursor) {
    return null
  }

  return result.data
}
