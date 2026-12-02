import { randomUUID } from 'node:crypto'

import type { McpHandlerRequestOptions, McpHttpHandler } from '@modelcontextprotocol/server'

import type { ReportError } from '#src/server/lifecycle'

import { trackLegacyHttpResponse } from './trackLegacyHttpResponse.ts'

const MAX_SESSIONS = 64
const IDLE_TIMEOUT_MS = 30 * 60_000

/**
 * Opens the MCP server and transport for one initialization request.
 *
 * @param sessionId - ID to issue in the initialization response.
 * @param publish - Makes this connection routable after initialization succeeds.
 * @param retire - Removes this connection from routing and schedules cleanup.
 * @returns The connected session. Clean up a partially opened connection before rejecting.
 */
export type ConnectSession = (
  sessionId: string,
  publish: () => void,
  retire: () => void,
) => Promise<Pick<McpHttpHandler, 'fetch' | 'close'>>

/** Dispatch is available only between successful initialization and the start of cleanup. */
interface SessionSlot {
  /**
   * @param request - HTTP request for this session.
   * @param options - SDK options for this request.
   * @returns The response, or undefined if the session closed before dispatch.
   */
  dispatch?(request: Request, options: McpHandlerRequestOptions): Promise<Response | undefined>
  /** @returns A shared promise for closing this session. */
  close: () => Promise<void>
}

/**
 * Tracks initializing, active and closing legacy HTTP sessions on one listener.
 *
 * @param reportError - Reports a failure while closing a session. Must return normally.
 * @returns Operations for initializing, dispatching to and closing sessions.
 */
export const createLegacyHttpSessionRegistry = (reportError: ReportError) => {
  const slots = new Map<string, SessionSlot>()
  let shutdown: Promise<void> | undefined

  return {
    /**
     * Reserves a slot and dispatches its first HTTP request.
     *
     * @param request - The initialization request.
     * @param options - SDK request options, including any parsed body.
     * @param connect - Connects the server and transport using the reserved ID.
     * @returns The response, or undefined if the session could not be admitted or closed before dispatch.
     */
    async initialize(
      request: Request,
      options: McpHandlerRequestOptions,
      connect: ConnectSession,
    ): Promise<Response | undefined> {
      if (shutdown !== undefined || slots.size >= MAX_SESSIONS) {
        return undefined
      }

      const id = randomUUID()
      let activeRequests = 0
      let timer: NodeJS.Timeout | undefined
      let closing: Promise<void> | undefined

      const slot: SessionSlot = { close }
      slots.set(id, slot)
      const connection = Promise.resolve().then(() =>
        closing === undefined ? connect(id, publish, retire) : undefined,
      )

      /**
       * Makes this session available for subsequent requests.
       *
       * @returns No value.
       */
      function publish(): void {
        if (closing === undefined) {
          slot.dispatch = serve
        }
      }

      /**
       * Removes this session from routing and starts closing it.
       *
       * @returns No value.
       */
      function retire(): void {
        void close()
      }

      /** @returns The shared promise for connection cleanup and removal of the slot. */
      function close(): Promise<void> {
        if (closing === undefined) {
          delete slot.dispatch
          clearTimeout(timer)
          closing = connection
            .then(
              (session) => session?.close(),
              () => undefined, // The initialization request already receives the connection error.
            )
            .catch(reportError)
            .finally(() => slots.delete(id))
        }
        return closing
      }

      /**
       * Releases this request after response delivery or a failure during dispatch.
       *
       * @returns No value.
       */
      function release(): void {
        activeRequests -= 1
        if (activeRequests === 0 && closing === undefined) {
          if (slot.dispatch === undefined) {
            retire()
          } else {
            timer = setTimeout(retire, IDLE_TIMEOUT_MS).unref()
          }
        }
      }

      /**
       * Keeps a session in use through both dispatch and response delivery.
       *
       * @param incoming - HTTP request for this session.
       * @param input - SDK request options for this call.
       * @returns The response to deliver, or undefined if shutdown overtook dispatch.
       */
      async function serve(
        incoming: Request,
        input: McpHandlerRequestOptions,
      ): Promise<Response | undefined> {
        activeRequests += 1
        clearTimeout(timer)
        try {
          const session = await connection
          if (session === undefined || closing !== undefined) {
            release()
            return undefined
          }
          const response = await session.fetch(incoming, input)
          return trackLegacyHttpResponse(response, incoming.signal, release)
        } catch (cause) {
          release()
          throw cause
        }
      }

      return serve(request, options)
    },

    /**
     * Dispatches to a published session if it is still accepting requests.
     *
     * @param id - Session ID supplied by the client.
     * @param request - Incoming HTTP request.
     * @param options - SDK request options for this call.
     * @returns The response, or undefined if the ID is unknown or inactive.
     */
    async dispatch(
      id: string,
      request: Request,
      options: McpHandlerRequestOptions,
    ): Promise<Response | undefined> {
      return slots.get(id)?.dispatch?.(request, options)
    },

    /** @returns A shared promise that settles after every allocated slot closes. */
    close(): Promise<void> {
      shutdown ??= Promise.all(Array.from(slots.values(), (slot) => slot.close())).then(
        () => undefined,
      )
      return shutdown
    },
  }
}
