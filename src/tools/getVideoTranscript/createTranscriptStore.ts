import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

import type { TranscriptData } from './transcriptData.ts'

/** Milliseconds until a stored result expires after its last successful use. */
export const TRANSCRIPT_STORE_TTL_MS = 30 * 60 * 1000
/** Maximum number of transcripts held at the same time. */
export const MAX_STORED_TRANSCRIPTS = 100
/** Total byte limit for UTF-8 JSON representations of stored transcripts. */
export const MAX_TRANSCRIPT_STORE_BYTES = 64 * 1024 * 1024

/**
 * Process-local storage with separate operations for saving, reading, and recording successful use.
 */
export type TranscriptStore = {
  /**
   * Copies and saves a newly retrieved transcript.
   *
   * @param transcriptId - Fresh UUID v4 for this retrieval.
   * @param transcript - Complete parsed transcript.
   * @param checkDeadline - Optional cancellation or timeout check.
   * @returns True on success or false if this transcript alone exceeds the byte limit.
   * @throws An Error for a duplicate ID, or the reason thrown by the deadline check.
   */
  readonly save: (
    transcriptId: string,
    transcript: TranscriptData,
    checkDeadline?: () => void,
  ) => boolean
  /**
   * Looks up a transcript without extending its lifetime or changing eviction order.
   *
   * @param transcriptId - ID of the stored transcript.
   * @returns The frozen transcript, or null if absent or expired.
   */
  readonly peek: (transcriptId: string) => TranscriptData | null
  /**
   * Refreshes expiration and eviction order after successfully building a continuation page.
   *
   * @param transcriptId - ID of the stored transcript.
   * @param checkDeadline - Optional cancellation or timeout check.
   * @returns False if the transcript is absent or expired, otherwise true.
   * @throws Propagates the deadline check's exception before refreshing the transcript.
   */
  readonly touch: (transcriptId: string, checkDeadline?: () => void) => boolean
}

type StoredTranscript = {
  readonly data: TranscriptData
  readonly bytes: number
  readonly lastUsedAt: number
}

/**
 * Copies and freezes transcript data, including its segments and errors.
 *
 * @param transcript - Parsed transcript to store.
 * @param checkDeadline - Optional cancellation or timeout check during the copy.
 * @returns A frozen copy of the transcript.
 * @throws Propagates exceptions from the deadline check.
 */
const copyTranscript = (transcript: TranscriptData, checkDeadline?: () => void): TranscriptData => {
  const segments = transcript.segments.map((segment): TranscriptSegment => {
    checkDeadline?.()
    return Object.freeze(
      segment.error === undefined
        ? {
            startSeconds: segment.startSeconds,
            endSeconds: segment.endSeconds,
            text: segment.text,
          }
        : {
            startSeconds: segment.startSeconds,
            endSeconds: segment.endSeconds,
            text: segment.text,
            error: Object.freeze({ message: segment.error.message }),
          },
    )
  })

  return Object.freeze({
    videoId: transcript.videoId,
    language: transcript.language,
    subtitleType: transcript.subtitleType,
    segments: Object.freeze(segments),
  })
}

/**
 * Creates a process-local transcript store with expiration, count, and byte limits.
 *
 * @remarks
 * Expired results are removed on access. If space is needed, the least recently used results are
 * evicted first.
 * A result that alone exceeds the byte limit is rejected before eviction. Frozen results are shared
 * across reads.
 *
 * @param now - Monotonic clock in milliseconds. Defaults to performance.now.
 * @returns Synchronous save, peek, and touch operations sharing the same storage.
 */
export const createTranscriptStore = (
  now: () => number = () => performance.now(),
): TranscriptStore => {
  // Map insertion order runs from least to most recently used.
  const entries = new Map<string, StoredTranscript>()
  let totalBytes = 0

  /**
   * Removes an entry and releases its byte count.
   *
   * @param transcriptId - ID of the entry to remove.
   * @param entry - Entry whose size is deducted from the store.
   * @returns No value.
   */
  const remove = (transcriptId: string, entry: StoredTranscript): void => {
    entries.delete(transcriptId)
    totalBytes -= entry.bytes
  }
  /**
   * Removes entries whose lifetime has elapsed.
   *
   * @param at - Monotonic time in milliseconds at which to check expiration.
   * @returns No value.
   */
  const pruneExpired = (at: number): void => {
    for (const [transcriptId, entry] of entries) {
      if (at - entry.lastUsedAt >= TRANSCRIPT_STORE_TTL_MS) {
        remove(transcriptId, entry)
      }
    }
  }

  return {
    /**
     * Saves a frozen copy after enforcing count and byte limits.
     *
     * @param transcriptId - Fresh UUID v4 for this retrieval.
     * @param transcript - Complete parsed transcript to retain.
     * @param checkDeadline - Optional cancellation or timeout check before committing changes.
     * @returns True if saved, or false if this transcript exceeds the byte limit.
     * @throws An Error for a duplicate ID, or the reason thrown by the deadline check.
     */
    save: (transcriptId, transcript, checkDeadline) => {
      checkDeadline?.()
      if (entries.has(transcriptId)) {
        throw new Error('Expected a new transcript ID for each saved result.')
      }

      const data = copyTranscript(transcript, checkDeadline)
      checkDeadline?.()
      const json = JSON.stringify(data)
      checkDeadline?.()
      const bytes = Buffer.byteLength(json, 'utf8')
      if (bytes > MAX_TRANSCRIPT_STORE_BYTES) {
        checkDeadline?.()
        return false
      }

      const at = now()
      // Check the deadline before eviction, then insert the new entry synchronously.
      checkDeadline?.()
      pruneExpired(at)
      while (
        entries.size >= MAX_STORED_TRANSCRIPTS ||
        totalBytes + bytes > MAX_TRANSCRIPT_STORE_BYTES
      ) {
        const oldest = entries.entries().next().value
        if (oldest === undefined) {
          throw new Error('Expected a stored transcript to remove.')
        }
        remove(oldest[0], oldest[1])
      }

      entries.set(transcriptId, { data, bytes, lastUsedAt: at })
      totalBytes += bytes
      return true
    },
    /**
     * Reads the entry without extending its lifetime.
     *
     * @param transcriptId - ID of the stored transcript.
     * @returns The stored transcript, or null if absent or expired.
     */
    peek: (transcriptId) => {
      pruneExpired(now())
      return entries.get(transcriptId)?.data ?? null
    },
    /**
     * Records successful use of a stored transcript.
     *
     * @param transcriptId - ID of the transcript to refresh.
     * @param checkDeadline - Optional cancellation or timeout check before refreshing the entry.
     * @returns True if refreshed, or false if the entry is absent or expired.
     * @throws Propagates an exception from the deadline check.
     */
    touch: (transcriptId, checkDeadline) => {
      const at = now()
      checkDeadline?.()
      pruneExpired(at)
      const entry = entries.get(transcriptId)
      if (entry === undefined) {
        return false
      }

      // Reinsert the key to move it to the end of the eviction order.
      entries.delete(transcriptId)
      entries.set(transcriptId, { ...entry, lastUsedAt: at })
      return true
    },
  }
}
