import type { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'

// Normal exits use --import to configure startup. Pending requests start the compiled application from this fixture.
const exitCode = process.env.SHUTDOWN_TEST_EXIT_CODE
if (exitCode !== undefined && exitCode !== '') {
  process.exitCode = Number(exitCode)
}

if (process.env.SHUTDOWN_TEST_KEEP_ALIVE === '1') {
  setInterval(() => {}, 10_000)
}

// The parent first confirms startup, then sends a signal to trigger the uncaught failure.
const uncaughtFailure = process.env.SHUTDOWN_TEST_UNCAUGHT_FAILURE
if (uncaughtFailure === 'exception' || uncaughtFailure === 'rejection') {
  process.once('SIGUSR2', () => {
    const cause = new Error('private-uncaught-failure')
    if (uncaughtFailure === 'exception') {
      throw cause
    }
    void Promise.reject(cause)
  })
}

if (process.env.SHUTDOWN_TEST_DELAYED_CLOSE_FAILURE === '1') {
  const { McpServer } = await import('@modelcontextprotocol/server')
  const repeatShutdown = process.env.SHUTDOWN_TEST_REPEAT_SHUTDOWN === '1'
  /**
   * Delay closure until the signal or timer, then inject a shutdown failure.
   *
   * @returns A promise that rejects after the configured delay.
   * @throws The injected close error, or a missing IPC channel error in repeated shutdown mode.
   */
  McpServer.prototype.close = async () => {
    await new Promise<void>((resolve) => {
      if (repeatShutdown) {
        const send = process.send?.bind(process)
        if (send === undefined) {
          throw new Error('Expected an IPC channel for repeated shutdown.')
        }
        // Hold close until SIGINT arrives so the test does not depend on a fixed delay.
        const keepAlive = setInterval(() => {}, 10_000)
        process.once('SIGINT', () => {
          send('SIGINT', () => {
            clearInterval(keepAlive)
            process.disconnect()
            resolve()
          })
        })
      } else {
        setTimeout(resolve, 50)
      }
    })
    throw new Error('Delayed close failure')
  }
}

// Exercise client creation failures through the same startup path for each transport.
const clientFailure = process.env.SHUTDOWN_TEST_CLIENT_FAILURE
if (clientFailure === 'stdio' || clientFailure === 'http') {
  const { runApplication } = await import('#src/runtime/runApplication')
  runApplication(clientFailure, () => {
    throw new Error('private-client-failure')
  })
}

const sdkMode = process.env.SHUTDOWN_TEST_SDK_MODE
if (sdkMode === 'http') {
  const rootUrl = process.env.SHUTDOWN_TEST_ROOT_URL
  if (!rootUrl) {
    throw new Error('Expected a local HTTP fixture URL.')
  }
  const { youtube } = await import('@googleapis/youtube')
  // Start the same compiled application without the development condition in the child.
  const { runApplication } = await import('#src/runtime/runApplication')
  runApplication('stdio', (apiKey) => youtube({ version: 'v3', auth: apiKey, rootUrl }))
} else if (sdkMode === 'delayed' || sdkMode === 'stalled') {
  const send = process.send?.bind(process)
  if (send === undefined) {
    throw new Error('Expected an IPC channel for pending SDK requests.')
  }
  const { runApplication } = await import('#src/runtime/runApplication')
  const { createYoutubeClient } = await import('#src/youtubeDataApi/createYoutubeClient')
  const expectedRequests = sdkMode === 'delayed' ? 2 : 1
  let requestCount = 0

  /**
   * Video list SDK signature used by the shutdown test.
   *
   * @param params - Video lookup parameters.
   * @param options - SDK stream options containing the request's abort signal.
   * @returns The status and stream or text of a completed request.
   */
  type StreamList = (
    params: youtube_v3.Params$Resource$Videos$List,
    options: StreamMethodOptions,
  ) => Promise<{ status: number; data: Readable | string }>

  runApplication('stdio', (apiKey) => {
    const client = createYoutubeClient(apiKey)
    // Override only this client's streaming list method while preserving the SDK configuration.
    const videos: { list: StreamList } = client.videos
    // Hold the request open to exercise the application's shutdown wait.
    /**
     * Simulate a delayed or stalled dependency during shutdown.
     *
     * @param _params - Lookup parameters prepared by the application.
     * @param options - Supplies the cancellation signal observed by the fixture.
     * @returns A pending promise in stalled mode or until cancellation in delayed mode.
     * @throws Rejects for a missing or already aborted signal, or after the simulated cancellation delay.
     */
    videos.list = (_params, options) => {
      const signal = options.signal
      if (!signal) {
        return Promise.reject(new Error('Expected an SDK signal.'))
      }
      requestCount += 1
      const requestNumber = requestCount
      const delayMs = requestNumber * 50

      return new Promise((_resolve, reject) => {
        signal.throwIfAborted()
        if (sdkMode === 'delayed') {
          signal.addEventListener(
            'abort',
            () => {
              // The second request finishes later and must still be awaited after the first rejects.
              setTimeout(() => reject(new DOMException('I/O was aborted', 'AbortError')), delayMs)
            },
            { once: true },
          )
        }
        // list runs after the API start log. IPC confirms that the request has actually started waiting.
        send('sdk-request-started', () => {
          if (requestNumber === expectedRequests) {
            process.disconnect()
          }
        })
      })
    }
    return client
  })
}
