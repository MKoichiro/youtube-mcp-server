import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'

/**
 * Runs one external subtitle acquisition stage and logs its start, outcome, and elapsed time at
 * debug level.
 *
 * @remarks
 * The log excludes the returned value, exception, and abort reason.
 *
 * @param stage - Binary preparation, subtitle listing, or subtitle download.
 * @param signal - Cancellation and deadline signal for this request.
 * @param run - Starts the stage and returns its acquisition result independently of cleanup.
 * @returns A promise resolving to the stage's result.
 * @throws Rejects with the abort reason if cancelled before or during the stage, or with an
 * exception from the operation.
 */
export const runTranscriptStage = async <T>(
  stage: 'prepare' | 'list' | 'download',
  signal: AbortSignal,
  run: () => Promise<Result<T>>,
): Promise<Result<T>> => {
  signal.throwIfAborted()
  const startedAt = performance.now()
  const params = { stage }
  logger.debug('transcript.stage.started', { params })

  let outcome: 'success' | 'failure' = 'failure'
  try {
    const result = await run()
    outcome = result.ok ? 'success' : 'failure'
    return result
  } finally {
    logger.debug('transcript.stage.completed', {
      params,
      outcome: signal.aborted ? 'cancelled' : outcome,
      durationMs: performance.now() - startedAt,
    })
    signal.throwIfAborted()
  }
}
