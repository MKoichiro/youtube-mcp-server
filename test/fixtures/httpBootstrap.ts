import { appendFileSync } from 'node:fs'
import { Server } from 'node:http'
import type { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'

const mode = process.env.HTTP_FIXTURE_MODE ?? 'entrypoint'
const controlled = mode === 'controlled'
const stalled = mode === 'stalled'
const send = process.send?.bind(process)
if (send === undefined) {
  throw new Error('Expected an IPC channel for the HTTP fixture.')
}

/**
 * Report fixture state over IPC, keeping it separate from stdout and application logs.
 *
 * @param message - State update to send to the parent.
 * @param disconnect - Close the IPC channel after sending. Defaults to keeping it open.
 * @returns No value.
 */
const notify = (message: object, disconnect = false): void => {
  send(message, () => {
    if (disconnect && process.connected) {
      process.disconnect()
    }
  })
}

// Let the OS assign a free port at listen time, avoiding a reserve-and-release race.
// Exercise production port validation, startup and cancellation through the public listen API.
// Bind the saved method to the server instance that is actually listening.
// eslint-disable-next-line @typescript-eslint/unbound-method
const originalListen = Server.prototype.listen
Server.prototype.listen = function (this: Server): Server {
  const requestsPath = process.env.PLAYLIST_TEST_REQUESTS
  if (requestsPath) {
    // Capture the protocol header received by the real HTTP server, without recording bodies.
    this.on('request', (request) => {
      const version = request.headers['mcp-protocol-version']
      if (request.method === 'POST') {
        const header = typeof version === 'string' ? version : 'missing'
        appendFileSync(requestsPath + '.protocol', header + '\n')
      }
    })
  }
  this.once('listening', () => {
    const address = this.address()
    if (address === null || typeof address === 'string') {
      throw new Error('Expected an IP address for the HTTP fixture.')
    }
    notify({ type: 'listening', port: address.port }, !controlled && !stalled)
  })
  originalListen.call(this, { port: 0, host: '127.0.0.1' })
  return this
} as typeof originalListen

const exitCode = process.env.HTTP_FIXTURE_EXIT_CODE
if (exitCode !== undefined && exitCode !== '') {
  process.exitCode = Number(exitCode)
}

if (stalled) {
  // Keep a dependency alive to exercise the shared process shutdown deadline.
  setInterval(() => {}, 10_000)
}

if (mode !== 'entrypoint') {
  // Without the development condition, #src resolves to the compiled application.
  const { runApplication } = await import('#src/runtime/runApplication')
  if (mode === 'youtube') {
    const rootUrl = process.env.HTTP_FIXTURE_ROOT_URL
    if (rootUrl === undefined || new URL(rootUrl).hostname !== '127.0.0.1') {
      throw new Error('Expected a loopback YouTube fixture URL.')
    }
    const { youtube } = await import('@googleapis/youtube')
    const { createGeminiAnalyzerFactory } = await import('./geminiAnalyzerFactory.ts')
    runApplication(
      'http',
      (apiKey) => youtube({ version: 'v3', auth: apiKey, rootUrl }),
      createGeminiAnalyzerFactory(process.env.HTTP_FIXTURE_GEMINI_BASE_URL),
    )
  } else if (controlled || stalled) {
    const { createYoutubeClient } = await import('#src/youtubeDataApi/createYoutubeClient')
    const pending = new Map<number, (reason: Error) => void>()
    let requestCount = 0

    if (controlled) {
      process.on('SIGINT', () => notify({ type: 'signal', signal: 'SIGINT' }))
      process.on('message', (message: unknown) => {
        if (
          typeof message !== 'object' ||
          message === null ||
          !('type' in message) ||
          message.type !== 'release' ||
          !('request' in message) ||
          typeof message.request !== 'number'
        ) {
          throw new Error('Expected a release command for a pending SDK request.')
        }
        const reject = pending.get(message.request)
        if (reject === undefined) {
          throw new Error('Expected a pending SDK request to release.')
        }
        pending.delete(message.request)
        reject(new DOMException('Fixture request aborted', 'AbortError'))
        notify({ type: 'sdk-released', request: message.request }, pending.size === 0)
      })
    }

    /**
     * Streaming video list operation replaced by the HTTP fixture.
     *
     * @param params - SDK parameters prepared by the application.
     * @param options - SDK stream options carrying the request's abort signal.
     * @returns The HTTP status and stream or text of a completed request.
     */
    type StreamList = (
      params: youtube_v3.Params$Resource$Videos$List,
      options: StreamMethodOptions,
    ) => Promise<{ status: number; data: Readable | string }>

    runApplication('http', (apiKey) => {
      const client = createYoutubeClient(apiKey)
      const videos: { list: StreamList } = client.videos
      /**
       * Hold an SDK request until released by the test or the process exits.
       *
       * @param _params - Video request parameters from the application.
       * @param options - Supplies the signal used to observe cancellation.
       * @returns A pending promise while the request is held.
       * @throws Rejects on explicit release, a missing signal or a signal already aborted.
       */
      videos.list = (_params, options) => {
        const signal = options.signal
        if (!signal) {
          return Promise.reject(new Error('Expected an SDK abort signal.'))
        }
        const request = ++requestCount
        return new Promise((_resolve, reject) => {
          signal.throwIfAborted()
          pending.set(request, reject)
          if (controlled) {
            signal.addEventListener('abort', () => notify({ type: 'sdk-aborted', request }), {
              once: true,
            })
          }
          notify({ type: 'sdk-started', request }, stalled)
        })
      }
      return client
    })
  } else {
    throw new Error('Unsupported HTTP fixture mode.')
  }
}
