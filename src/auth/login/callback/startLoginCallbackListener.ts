import { addAbortListener, once } from 'node:events'
import { createServer, type Server } from 'node:http'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { handleLoginCallbackRequest } from './handleLoginCallbackRequest.ts'

const HOST = '127.0.0.1'
const LOGIN_TIMEOUT_MS = 10 * 60_000
const RESPONSE_GRACE_MS = 1_000

export interface LoginCallbackListener extends AsyncDisposable {
  /** Redirect URI shared by the consent request and subsequent token exchange. */
  readonly redirectUri: string
  /** First code or failure, delivered after the listener closes. */
  readonly result: Promise<Result<string>>
}

/**
 * Stop accepting connections and close any still open after the browser response grace period.
 *
 * @param server - Loopback callback server to close.
 * @returns Resolves once the server has closed.
 */
const closeListener = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => server.closeAllConnections(), RESPONSE_GRACE_MS).unref()
    server.close(() => {
      clearTimeout(timer)
      resolve()
    })
  })

/**
 * Wait for one Google consent callback on an available loopback port.
 *
 * @param expectedState - State sent in the consent request for this login.
 * @param signal - Cancels the login from the terminal.
 * @returns A disposable listener exposing the redirect URI and eventual result, or a failure if startup fails.
 */
export const startLoginCallbackListener = async (
  expectedState: string,
  signal: AbortSignal,
): Promise<Result<LoginCallbackListener>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }

  const lifetime = new AbortController()
  const deadline = AbortSignal.timeout(LOGIN_TIMEOUT_MS)
  const stop = AbortSignal.any([signal, lifetime.signal, deadline])
  const serverFailure = Symbol(EN.AUTH_CALLBACK_LISTENER_FAILED)
  /**
   * Determine why the callback listener stopped.
   *
   * @returns The failure for a listener error, timeout or cancellation.
   */
  const stopFailure = () => {
    if (stop.reason === serverFailure) {
      return failure(EN.AUTH_CALLBACK_LISTENER_FAILED)
    }
    return failure(
      deadline.aborted && stop.reason === deadline.reason
        ? EN.AUTH_CALLBACK_TIMEOUT
        : EN.AUTH_LOGIN_ABORTED,
    )
  }

  const server = createServer()
  server.on('error', () => lifetime.abort(serverFailure))
  let redirectUri: URL
  try {
    await once(server.listen(0, HOST), 'listening', { signal: stop })
    stop.throwIfAborted()
    const address = server.address()
    if (address === null || typeof address === 'string') {
      throw new Error('Expected a TCP listening address.')
    }
    redirectUri = new URL(`http://${HOST}:${address.port}/`)
  } catch {
    const result = stop.aborted ? stopFailure() : failure(EN.AUTH_CALLBACK_LISTENER_FAILED)
    await closeListener(server)
    return result
  }

  let abortListener: Disposable | undefined
  const result = new Promise<Result<string>>((resolve) => {
    let settled = false
    /**
     * Settle the listener with the first callback or cancellation outcome.
     *
     * @param outcome - Authorization code or failure to deliver.
     * @returns No value.
     */
    const finish = (outcome: Result<string>): void => {
      if (!settled) {
        settled = true
        resolve(outcome)
      }
    }

    abortListener = addAbortListener(stop, () => finish(stopFailure()))
    server.on('request', (request, response) => {
      if (settled) {
        response.writeHead(410, { Connection: 'close' }).end()
        return
      }
      const outcome = handleLoginCallbackRequest(request, response, redirectUri, expectedState)
      if (outcome !== undefined) {
        finish(outcome)
      }
    })
  }).finally(() => {
    abortListener?.[Symbol.dispose]()
    return closeListener(server)
  })

  return success({
    redirectUri: redirectUri.href,
    result,
    /**
     * Cancel the listener and wait for its connections to close.
     *
     * @returns Resolves after the listener has finished closing.
     */
    async [Symbol.asyncDispose]() {
      lifetime.abort()
      await result
    },
  })
}
