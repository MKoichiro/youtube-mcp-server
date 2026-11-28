import type { McpServer } from '@modelcontextprotocol/server'

/**
 * Waits for registered tools to finish their work.
 *
 * @returns A promise resolved once the instance's tools finish.
 */
export type WaitForTools = () => Promise<void>

/**
 * Reports a failure and must return normally so shutdown can continue.
 *
 * @param cause - Failure to record.
 * @returns No value.
 */
export type ReportError = (cause: unknown) => void

/** Manages shutdown of MCP instances, running tools, and cleanup that outlives a response. */
export interface McpServerLifecycle {
  /** Whether close has been called and registration of new MCP instances has stopped. */
  readonly stopping: boolean
  /**
   * Tracks an MCP instance and a function that waits for its tools after disconnection.
   *
   * @param server - The MCP instance to track.
   * @param waitForTools - Function that waits for this instance's tools to finish.
   * @returns No value.
   * @throws When registration is attempted after shutdown has started.
   */
  track(server: McpServer, waitForTools: WaitForTools): void
  /**
   * Tracks cleanup started by an active tool until process shutdown completes.
   *
   * @param cleanup - Cleanup promise that may outlive the tool's response.
   * The tool registers cleanup when it starts. Rejections are passed to reportError.
   * @returns No value.
   */
  trackCleanup(cleanup: Promise<unknown>): void
  /**
   * Stops accepting MCP instances immediately and waits for tracked connections and tools.
   * After all tools finish, including those on connections already closed by the SDK, waits for pending cleanup.
   * Repeated calls return the same promise.
   *
   * @returns The shared promise for connection shutdown, tool completion, and pending cleanup.
   */
  close(): Promise<void>
}

/**
 * Creates MCP lifecycle management independent of transport and process exit.
 *
 * @param reportError - Reports failures during connection shutdown, tool draining, or cleanup. Must return normally.
 * @returns A lifecycle for registering instances and cleanup and awaiting their completion.
 */
export const createMcpServerLifecycle = (reportError: ReportError): McpServerLifecycle => {
  const activeServers = new Set<McpServer>()
  const pendingCloses = new Set<Promise<void>>()
  const pendingCleanups = new Set<Promise<unknown>>()
  let stopping = false
  let closing: Promise<void> | undefined

  return {
    /**
     * Reports whether this lifecycle has stopped accepting new instances.
     *
     * @returns True once close has begun.
     */
    get stopping() {
      return stopping
    },

    /**
     * Registers one server and drains its tools when it closes.
     *
     * @param server - Server to track until it and its tools finish.
     * @param waitForTools - Function that waits for this server's active tools.
     * @returns No value.
     * @throws An Error if shutdown has already started.
     */
    track(server, waitForTools) {
      if (stopping) {
        throw new Error('Cannot track an MCP server during shutdown.')
      }

      const close = server.close.bind(server)
      const onclose = server.server.onclose
      let pendingClose: Promise<void> | undefined
      activeServers.add(server)

      /**
       * Starts or joins this server's close operation.
       *
       * @param closeConnection - Whether the server still needs an explicit close request.
       * @returns The shared promise for connection and tool completion.
       */
      const startClosing = (closeConnection: boolean): Promise<void> => {
        if (pendingClose !== undefined) {
          return pendingClose
        }

        // Publish the promise before calling the original close, which may call onclose synchronously.
        const pending = Promise.resolve()
          .then(() => {
            if (closeConnection) {
              return close()
            }
          })
          .catch(reportError)
          .then(waitForTools)
          .catch(reportError)
          .finally(() => {
            pendingCloses.delete(pending)
            activeServers.delete(server)
          })

        pendingClose = pending
        pendingCloses.add(pending)
        return pending
      }

      server.close = () => startClosing(true)
      server.server.onclose = () => {
        try {
          onclose?.call(server.server)
        } finally {
          // When the SDK closes the connection first, just wait for the remaining tools.
          void startClosing(false)
        }
      }
    },

    /**
     * Registers a tool's cleanup promise and reports failures.
     *
     * @param cleanup - Work that may finish after the tool sends its response.
     * @returns No value.
     */
    trackCleanup(cleanup) {
      const pending = cleanup.catch(reportError).finally(() => {
        pendingCleanups.delete(pending)
      })
      pendingCleanups.add(pending)
    },

    /**
     * Stops accepting new instances and drains tracked work.
     *
     * @returns The shared promise settled after tracked connections, tools, and cleanup finish.
     */
    close() {
      if (closing === undefined) {
        // Stop accepting new instances synchronously.
        stopping = true
        closing = Promise.resolve().then(async () => {
          for (const server of activeServers) {
            void server.close()
          }
          // Wait for all instances, including those the SDK has already started closing.
          await Promise.allSettled(pendingCloses)
          // A tool already running may register cleanup after shutdown starts.
          await Promise.allSettled(pendingCleanups)
        })
      }
      return closing
    },
  }
}
