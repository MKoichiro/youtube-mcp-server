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

/** stdout と製品ログへ混入させず，fixture の状態を親プロセスへ渡す． */
const notify = (message: object, disconnect = false): void => {
  send(message, () => {
    if (disconnect && process.connected) {
      process.disconnect()
    }
  })
}

// 公開 API だけを差し替え，予約・解放を挟まず OS に空きポートを割り当てさせる．
// 製品の HTTP_PORT 検証と listen の完了・中止処理はそのまま実行する．
// call(this, ...) で，待受を開始する実インスタンスを明示して呼ぶ．
// eslint-disable-next-line @typescript-eslint/unbound-method
const originalListen = Server.prototype.listen
Server.prototype.listen = function (this: Server): Server {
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
  // 非協力的な依存処理があっても，共通期限でプロセスを終了できるか確認する．
  setInterval(() => {}, 10_000)
}

if (mode !== 'entrypoint') {
  // development 条件なしの #src はビルド済みのコードを参照する．
  const { runApplication } = await import('#src/runtime/runApplication')
  if (mode === 'youtube') {
    const rootUrl = process.env.HTTP_FIXTURE_ROOT_URL
    if (rootUrl === undefined || new URL(rootUrl).hostname !== '127.0.0.1') {
      throw new Error('Expected a loopback YouTube fixture URL.')
    }
    const { youtube } = await import('@googleapis/youtube')
    runApplication('http', (apiKey) => youtube({ version: 'v3', auth: apiKey, rootUrl }))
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

    type StreamList = (
      params: youtube_v3.Params$Resource$Videos$List,
      options: StreamMethodOptions,
    ) => Promise<{ status: number; data: Readable | string }>

    runApplication('http', (apiKey) => {
      const client = createYoutubeClient(apiKey)
      const videos: { list: StreamList } = client.videos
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
