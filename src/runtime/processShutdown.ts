import { abortLogging, logger, shutdownLogging } from '#src/logging/index'

const SHUTDOWN_DEADLINE_MS = 1_000

/** Shutdown reasons and default exit codes when the process has no existing exit code. */
export const EXIT_CODES = {
  INVALID_ARGUMENTS: 1,
  CONFIGURATION_ERROR: 1,
  STARTUP_ERROR: 1,
  HTTP_SERVER_ERROR: 1,
  UNEXPECTED_ERROR: 1,
  CONNECTION_CLOSED: 0,
  SIGINT: 130,
  SIGTERM: 143,
} as const

/**
 * Process shutdown reason defined by the exit code table.
 *
 * @useDeclaredType
 */
export type ShutdownReason = keyof typeof EXIT_CODES

/** Process shutdown state and stop operation. */
export interface ProcessShutdown<Reason extends ShutdownReason> {
  /** True once the first stop request is accepted. */
  readonly stopping: boolean
  /**
   * Starts cleanup synchronously and waits for it and the logging destination to finish.
   * Repeated calls retain the first reason and return the same promise.
   *
   * @param reason - Shutdown reason used by the first call.
   * @returns A shared promise that settles after cleanup and logging finish.
   */
  readonly stop: (reason: Reason) => Promise<void>
}

/** Transport-specific cleanup and process shutdown callbacks. */
export interface ProcessShutdownOptions<Reason extends ShutdownReason> {
  /**
   * Starts the transport's cleanup operations synchronously.
   *
   * @returns The promises for all cleanup operations started by the callback.
   */
  readonly beginCleanup: () => readonly Promise<void>[]
  /**
   * Reports a cleanup rejection. This callback must return normally.
   *
   * @param cause - Failure reported by a cleanup operation.
   * @returns No value.
   */
  readonly reportError: (cause: unknown) => void
  /**
   * Overrides the default server.stopping log when supplied. This callback must return normally.
   *
   * @param reason - Reason for the first stop request.
   * @param exitCode - Exit code selected for shutdown.
   * @returns No value.
   */
  readonly onStopping?: (reason: Reason, exitCode: number) => void
  /**
   * Runs on timeout before logging is aborted and the process exits.
   *
   * @returns No value.
   */
  readonly onDeadline?: () => void
}

/**
 * Accepts the first stop request and gives cleanup and logging a shared deadline.
 *
 * @remarks
 * Preserves the first request's reason and any existing nonzero exit code.
 * Calls beginCleanup synchronously, reports cleanup failures, and then shuts down logging.
 * The unreferenced timer aborts logging and exits if the process is still running at the deadline.
 * Transport callbacks handle startup cancellation and forced disconnection.
 *
 * @param options - Cleanup, reporting, and timeout callbacks.
 * @returns A shutdown state getter and a stop function that waits for shutdown to finish.
 */
export const createProcessShutdown = <Reason extends ShutdownReason = ShutdownReason>(
  options: ProcessShutdownOptions<Reason>,
): ProcessShutdown<Reason> => {
  let completion: Promise<void> | undefined

  /**
   * Initiates shutdown for the first request and shares its completion with later callers.
   *
   * @param reason - Reason determining the default exit code and shutdown diagnostics.
   * @returns The shared promise for cleanup and log shutdown.
   */
  const stop = (reason: Reason): Promise<void> => {
    if (completion !== undefined) {
      return completion
    }

    // Publish the promise first so a synchronous reentrant call can share it.
    let resolveCompletion!: () => void
    let rejectCompletion!: (cause: unknown) => void
    const pending = new Promise<void>((resolve, reject) => {
      resolveCompletion = resolve
      rejectCompletion = reject
    })
    completion = pending

    const exitCode = Number(process.exitCode) || EXIT_CODES[reason]
    process.exitCode = exitCode
    setTimeout(() => {
      try {
        options.onDeadline?.()
      } finally {
        abortLogging()
        process.exit(exitCode)
      }
    }, SHUTDOWN_DEADLINE_MS).unref()
    if (options.onStopping === undefined) {
      logger.info('server.stopping', { reason, exitCode })
    } else {
      options.onStopping(reason, exitCode)
    }

    // Start cleanup immediately so new MCP instances are rejected synchronously.
    const pendingCleanup = options.beginCleanup()

    void (async () => {
      try {
        const results = await Promise.allSettled(pendingCleanup)
        for (const result of results) {
          if (result.status === 'rejected') {
            options.reportError(result.reason)
          }
        }
      } finally {
        await shutdownLogging()
      }
    })().then(resolveCompletion, rejectCompletion)

    return pending
  }

  return {
    /**
     * Reports whether the first stop request has begun.
     *
     * @returns True once the shutdown promise has been registered.
     */
    get stopping() {
      return completion !== undefined
    },
    stop,
  }
}
