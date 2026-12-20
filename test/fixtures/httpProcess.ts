import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { fileURLToPath } from 'node:url'

import { YTF } from './youtube.ts'

/**
 * Select additional child-local Google responses for a built-server scenario.
 *
 * @inline
 */
export type PlaylistTestScenario =
  'channelSubscriptions' | 'commentListings' | 'commentWrites' | 'movePlaylistItem'

const projectRoot = fileURLToPath(new URL('../../', import.meta.url))
const entrypoint = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const bootstrap = new URL('./httpBootstrap.ts', import.meta.url)

/**
 * Read newline-terminated JSON logs, leaving an incomplete final line for the next update.
 *
 * @param output - Accumulated log text.
 * @returns Parsed records for all complete lines.
 * @throws A SyntaxError if a completed line is invalid JSON.
 */
export const parseHttpRecords = (output: string): Record<string, unknown>[] =>
  output
    .split('\n')
    .slice(0, -1)
    .map((line) => JSON.parse(line) as Record<string, unknown>)

/**
 * Start an HTTP process and observe its state and exit through IPC and process events.
 *
 * @param options - Optional launch mode, YouTube endpoint, Gemini endpoint and settings, playlist record, request
 * log and initial exit code. Defaults to the application entry point. A playlist record enables the child-local
 * Google response fixture. Only the youtube mode sends analysis requests to the Gemini endpoint. Without a Gemini
 * API key, the server starts without video analysis.
 * @returns The child, captured output, wait operations and cleanup function.
 */
export const startHttpProcess = (
  options: {
    mode?: 'entrypoint' | 'youtube' | 'controlled' | 'stalled'
    rootUrl?: string
    geminiBaseUrl?: string
    geminiApiKey?: string
    geminiModel?: string
    playlistRecordPath?: string
    playlistRequestsPath?: string
    playlistScenario?: PlaylistTestScenario | undefined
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
        // Replace any Gemini settings inherited from the developer's environment.
        YOUTUBE_MCP_GEMINI_API_KEY: options.geminiApiKey ?? '',
        YOUTUBE_MCP_GEMINI_MODEL: options.geminiModel ?? '',
        PLAYLIST_TEST_RECORD: options.playlistRecordPath,
        PLAYLIST_TEST_REQUESTS: options.playlistRequestsPath,
        PLAYLIST_TEST_SCENARIO: options.playlistScenario,
        HTTP_FIXTURE_MODE: mode,
        HTTP_FIXTURE_ROOT_URL: options.rootUrl ?? '',
        HTTP_FIXTURE_GEMINI_BASE_URL: options.geminiBaseUrl ?? '',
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

  /**
   * Wait until a condition produces a value or the process stops.
   *
   * @typeParam T - Value produced when the condition is met.
   * @param read - Returns the desired value, or `undefined` while waiting.
   * @param label - Description for timeout and premature exit errors.
   * @param timeout - Maximum wait in milliseconds, defaulting to 15000.
   * @returns The first defined value.
   * @throws Rejects if the process exits before the condition is met or the timeout expires.
   */
  const waitFor = <T>(read: () => T | undefined, label: string, timeout = 15_000): Promise<T> =>
    new Promise((resolve, reject) => {
      /**
       * Release the timer and update listener for this wait.
       *
       * @returns No value.
       */
      const cleanup = (): void => {
        clearTimeout(timer)
        updates.off('update', check)
      }
      /**
       * Check the current condition after a process update.
       *
       * @returns No value.
       */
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
    /** @returns All stdout text received so far. */
    get stdout() {
      return stdout
    },
    /** @returns All stderr text received so far. */
    get stderr() {
      return stderr
    },
    /** @returns Whether the child process has closed. */
    get exited() {
      return exit !== undefined
    },
    /**
     * Wait for the server to report its listening address.
     *
     * @returns The loopback MCP URL.
     * @throws Rejects if startup fails, the wait expires or the port is invalid.
     */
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
    /**
     * Wait for a minimum number of matching IPC messages.
     *
     * @param type - IPC message type to match.
     * @param count - Required number of messages. Defaults to one.
     * @returns All matching messages received so far.
     * @throws Rejects on premature exit or timeout.
     */
    waitForMessages(type: string, count = 1): Promise<readonly Record<string, unknown>[]> {
      return waitFor(() => {
        const matching = messages.filter((message) => message.type === type)
        return matching.length >= count ? matching : undefined
      }, `${count} ${type} messages`)
    },
    /**
     * Wait for a minimum number of matching log records.
     *
     * @param event - Log event to match.
     * @param count - Required number of records.
     * @returns All matching records received so far.
     * @throws Rejects on premature exit or timeout.
     */
    waitForRecords(event: string, count: number): Promise<readonly Record<string, unknown>[]> {
      return waitFor(() => {
        const matching = parseHttpRecords(stderr).filter((record) => record.event === event)
        return matching.length >= count ? matching : undefined
      }, `${count} ${event} records`)
    },
    /**
     * Wait for the child process to close.
     *
     * @returns The exit code or terminating signal.
     * @throws Rejects if waiting for exit fails or times out.
     */
    waitForExit(): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
      return waitFor(() => exit, 'HTTP process exit', 4_000)
    },
    /**
     * Terminate a running child and release its input stream.
     *
     * @returns Resolves after the process closes.
     */
    async dispose(): Promise<void> {
      if (exit === undefined) {
        child.kill('SIGKILL')
      }
      child.stdin?.destroy()
      await closed
    },
  }
}
