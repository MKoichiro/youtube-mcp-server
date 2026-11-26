import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { fileURLToPath } from 'node:url'

import { YTF } from './youtube.ts'

const projectRoot = fileURLToPath(new URL('../../', import.meta.url))
const entrypoint = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const bootstrap = new URL('./httpBootstrap.ts', import.meta.url)

/** 改行まで出力された JSON ログを読む．未完の末尾は次の更新を待つ． */
export const parseHttpRecords = (output: string): Record<string, unknown>[] =>
  output
    .split('\n')
    .slice(0, -1)
    .map((line) => JSON.parse(line) as Record<string, unknown>)

/**
 * 実 HTTP プロセスを起動し，IPC の状態通知と終了をイベントで待つ．
 * @param options - テスト用の起動方式，YouTube の送信先，初期の終了コード．
 * playlistRecordPath を指定すると通常入口の子でテスト用の連携記録と Google の固定応答を使う．
 * @returns 子プロセス，記録された出力，待受・状態更新・終了を待つ操作と後片付けの関数．
 */
export const startHttpProcess = (
  options: {
    mode?: 'entrypoint' | 'youtube' | 'controlled' | 'stalled'
    rootUrl?: string
    playlistRecordPath?: string
    exitCode?: number
  } = {},
) => {
  const mode = options.mode ?? 'entrypoint'
  const child = spawn(
    process.execPath,
    mode === 'entrypoint'
      ? [
          '--enable-source-maps',
          '--import',
          bootstrap.href,
          ...(options.playlistRecordPath === undefined
            ? []
            : ['--import', new URL('./playlistGoogle.ts', import.meta.url).href]),
          entrypoint,
          '--transport',
          'http',
        ]
      : ['--enable-source-maps', fileURLToPath(bootstrap)],
    {
      cwd: projectRoot,
      stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
      env: {
        ...process.env,
        NODE_OPTIONS: '',
        LOG_LEVEL: 'debug',
        YOUTUBE_API_KEY: ` \t${YTF.API_KEY.DUMMY}\n `,
        HTTP_PORT: '3000',
        HTTP_ALLOWED_HOSTS: 'localhost,127.0.0.1,[::1]',
        HTTP_ALLOWED_ORIGINS: 'localhost,127.0.0.1,[::1]',
        PLAYLIST_TEST_RECORD: options.playlistRecordPath,
        HTTP_FIXTURE_MODE: mode,
        HTTP_FIXTURE_ROOT_URL: options.rootUrl ?? '',
        HTTP_FIXTURE_EXIT_CODE: options.exitCode?.toString() ?? '',
      },
    },
  )
  const updates = new EventEmitter()
  const messages: Record<string, unknown>[] = []
  let stdout = ''
  let stderr = ''
  let spawnError: Error | undefined
  let exit: { code: number | null; signal: NodeJS.Signals | null } | undefined
  const closed = new Promise<void>((resolve) => {
    child.once('close', (code, signal) => {
      exit = { code, signal }
      updates.emit('update')
      resolve()
    })
  })
  child.once('error', (error) => {
    spawnError = error
    updates.emit('update')
  })
  child.on('message', (message: unknown) => {
    if (typeof message === 'object' && message !== null) {
      messages.push(message as Record<string, unknown>)
      updates.emit('update')
    }
  })
  child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
    stdout += chunk
    updates.emit('update')
  })
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk
    updates.emit('update')
  })

  const waitFor = <T>(read: () => T | undefined, label: string, timeout = 15_000): Promise<T> =>
    new Promise((resolve, reject) => {
      const cleanup = (): void => {
        clearTimeout(timer)
        updates.off('update', check)
      }
      const check = (): void => {
        const value = read()
        if (value !== undefined) {
          cleanup()
          resolve(value)
        } else if (spawnError !== undefined || exit !== undefined) {
          cleanup()
          reject(
            new Error(`HTTP fixture exited before ${label}.\n${stderr}`, { cause: spawnError }),
          )
        }
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error(`Timed out waiting for ${label}.\n${stderr}`))
      }, timeout)
      updates.on('update', check)
      check()
    })

  return {
    child,
    get stdout() {
      return stdout
    },
    get stderr() {
      return stderr
    },
    get exited() {
      return exit !== undefined
    },
    async endpoint(): Promise<URL> {
      const message = await waitFor(
        () => messages.find((entry) => entry.type === 'listening'),
        'HTTP listening',
      )
      if (typeof message.port !== 'number') {
        throw new Error('Expected a numeric listening port from the HTTP fixture.')
      }
      return new URL(`http://127.0.0.1:${message.port}/mcp`)
    },
    waitForMessages(type: string, count = 1): Promise<readonly Record<string, unknown>[]> {
      return waitFor(() => {
        const matching = messages.filter((message) => message.type === type)
        return matching.length >= count ? matching : undefined
      }, `${count} ${type} messages`)
    },
    waitForRecords(event: string, count: number): Promise<readonly Record<string, unknown>[]> {
      return waitFor(() => {
        const matching = parseHttpRecords(stderr).filter((record) => record.event === event)
        return matching.length >= count ? matching : undefined
      }, `${count} ${event} records`)
    },
    waitForExit(): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
      return waitFor(() => exit, 'HTTP process exit', 4_000)
    },
    async dispose(): Promise<void> {
      if (exit === undefined) {
        child.kill('SIGKILL')
      }
      child.stdin?.destroy()
      await closed
    },
  }
}
