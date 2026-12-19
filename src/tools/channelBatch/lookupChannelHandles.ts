import type { Result } from '#src/result/index'

/** Limit applies independently to each tool invocation. */
const MAX_CONCURRENT_HANDLE_LOOKUPS = 5

/**
 * Resolves distinct handles with up to five requests in flight. A finished worker takes the
 * next handle immediately. Ordinary lookup failures occupy their own result slots.
 *
 * @typeParam T - A channel ID or a complete channel row, depending on the lookup.
 * @param handles - Distinct normalized handles in first-seen order.
 * @param lookup - Fetches one handle, returning null for a completed lookup without a match.
 * @param signal - Shared cancellation signal for queued and running lookups.
 * @returns One result per handle in input order, independent of completion order.
 * @throws The abort reason after active lookups settle or an unexpected lookup exception.
 */
export const lookupChannelHandles = async <T>(
  handles: readonly string[],
  lookup: (handle: string, signal: AbortSignal) => Promise<Result<T | null>>,
  signal: AbortSignal,
): Promise<ReadonlyMap<string, Result<T | null>>> => {
  signal.throwIfAborted()
  const pending = handles.entries()
  const rows: [string, Result<T | null>][] = []

  /**
   * Consumes the shared iterator, claiming one position before each await.
   *
   * @returns A promise resolving without a value when no handles remain.
   */
  const worker = async (): Promise<void> => {
    for (const [index, handle] of pending) {
      signal.throwIfAborted()
      const result = await lookup(handle, signal)
      signal.throwIfAborted()
      rows[index] = [handle, result]
    }
  }
  const count = Math.min(handles.length, MAX_CONCURRENT_HANDLE_LOOKUPS)
  // Keep the tool tracked until all in-flight requests have finished cancellation and cleanup.
  const workers = await Promise.allSettled(Array.from({ length: count }, worker))
  signal.throwIfAborted()
  for (const outcome of workers) {
    if (outcome.status === 'rejected') {
      throw outcome.reason
    }
  }
  return new Map(rows)
}
