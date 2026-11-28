import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { shutdownSuite } from '#test/cases/e2e/shutdown'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = shutdownSuite.cases

const projectRoot = fileURLToPath(new URL('../../', import.meta.url))
const serverUrl = new URL('../../dist/src/index.js', import.meta.url)
const fixtureUrl = new URL('../fixtures/shutdownBootstrap.ts', import.meta.url).href
type Trigger = 'eof' | 'SIGINT' | 'SIGTERM'

/**
 * Start the SDK and logger and collect stderr and the exit code after requesting shutdown.
 *
 * @param trigger - EOF or the signal that requests shutdown.
 * @param options - Overrides for pending SDK work, exit state and shutdown behavior. Defaults to the ordinary server fixture.
 * @returns Resolves with the exit status, logs, timing and observations about repeated signals and HTTP disconnection.
 * @throws Rejects on a fixture or child error, premature exit, or startup or shutdown timeout.
 */
const runServer = async (
  trigger: Trigger,
  options: {
    delayedCloseFailure?: boolean
    keepAlive?: boolean
    exitCode?: number
    repeatShutdown?: boolean
    pendingSdk?: 'http' | 'delayed' | 'stalled'
  } = {},
) => {
  const usesIpc =
    options.repeatShutdown || options.pendingSdk === 'delayed' || options.pendingSdk === 'stalled'
  const expectedRequests = options.pendingSdk === 'delayed' ? 2 : 1
  let onHttpClose: (() => void) | undefined
  let httpConnectionClosed = false
  const httpServer =
    options.pendingSdk === 'http'
      ? await createYoutubeHttpServer((_request, response) => {
          // Withhold response headers so the parent can observe disconnection when the SDK signal fires.
          response.once('close', () => {
            httpConnectionClosed = true
            onHttpClose?.()
          })
          stop()
        })
      : undefined
  let child
  try {
    child = spawn(
      process.execPath,
      options.pendingSdk
        ? ['--enable-source-maps', fileURLToPath(fixtureUrl)]
        : ['--enable-source-maps', '--import', fixtureUrl, fileURLToPath(serverUrl)],
      {
        cwd: projectRoot,
        stdio: ['pipe', 'pipe', 'pipe', usesIpc ? 'ipc' : 'ignore'],
        env: {
          ...process.env,
          NODE_OPTIONS: '',
          LOG_LEVEL: options.pendingSdk ? 'debug' : 'info',
          YOUTUBE_API_KEY: 'test-api-key',
          // Override the parent environment with the settings for each test.
          SHUTDOWN_TEST_EXIT_CODE: options.exitCode?.toString() ?? '',
          SHUTDOWN_TEST_KEEP_ALIVE: options.keepAlive ? '1' : '0',
          SHUTDOWN_TEST_DELAYED_CLOSE_FAILURE: options.delayedCloseFailure ? '1' : '0',
          SHUTDOWN_TEST_REPEAT_SHUTDOWN: options.repeatShutdown ? '1' : '0',
          SHUTDOWN_TEST_SDK_MODE: options.pendingSdk ?? '',
          SHUTDOWN_TEST_ROOT_URL: httpServer?.rootUrl ?? '',
        },
      },
    )
  } catch (cause) {
    await httpServer?.close()
    throw cause
  }
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
  // Adding IPC makes the stdio types nullable. Keep the verified pipe references for subsequent use.
  const { stdin, stdout: serverStdout, stderr: serverStderr } = child
  if (stdin === null || serverStdout === null || serverStderr === null) {
    child.kill('SIGKILL')
    await closed
    await httpServer?.close()
    throw new Error('Expected piped stdin, stdout, and stderr for the test server.')
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  let stderr = ''
  let stdout = ''
  let stoppedAt: number | undefined
  let repeatedShutdown = false
  let repeatedSignalReceived = false
  let startedRequests = 0
  let requestedTools = false
  let onTimeout: (() => void) | undefined
  /**
   * Request shutdown once and start the shutdown timer.
   *
   * @returns No value. Sends the chosen signal or closes stdin.
   */
  const stop = (): void => {
    if (stoppedAt !== undefined) {
      return
    }
    stoppedAt = performance.now()
    // Measure the shutdown timeout from the stop request, independently of the startup wait.
    clearTimeout(timer)
    timer = setTimeout(() => onTimeout?.(), 4_000)
    if (trigger === 'eof') {
      stdin.end()
    } else {
      child.kill(trigger)
    }
  }

  try {
    return await new Promise<{
      code: number | null
      signal: NodeJS.Signals | null
      stderr: string
      stdout: string
      elapsedMs: number
      repeatedSignalReceived: boolean
      httpRequestCount: number
      httpConnectionClosed: boolean
    }>((resolve, reject) => {
      let exit: { code: number | null; signal: NodeJS.Signals | null } | undefined
      /**
       * Settle the observation when all required shutdown events have arrived.
       *
       * @returns No value. Resolves the test result after exit and any required HTTP disconnect.
       */
      const complete = (): void => {
        // Verify HTTP disconnection before fixture.close performs cleanup.
        if (exit === undefined || (httpServer !== undefined && !httpConnectionClosed)) {
          return
        }
        resolve({
          ...exit,
          stderr,
          stdout,
          elapsedMs: performance.now() - stoppedAt!,
          repeatedSignalReceived,
          httpRequestCount: httpServer?.requests.length ?? 0,
          httpConnectionClosed,
        })
      }
      onHttpClose = complete

      onTimeout = () => reject(new Error(`Server did not stop. ${stderr}`))
      timer = setTimeout(() => reject(new Error(`Server did not start. ${stderr}`)), 15_000)
      child.once('error', reject)
      child.on('message', (message: unknown) => {
        if (message === 'SIGINT') {
          repeatedSignalReceived = true
        }
        if (message === 'sdk-request-started') {
          startedRequests += 1
          if (startedRequests === expectedRequests) {
            stop()
          }
        }
      })
      stdin.once('error', reject)
      serverStderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
        if (options.repeatShutdown && !repeatedShutdown && stderr.includes('server.stopping')) {
          repeatedShutdown = true
          child.kill('SIGINT')
        }
        if (!stderr.includes('server.starting')) {
          return
        }
        if (!options.delayedCloseFailure && !options.pendingSdk) {
          stop()
        }
      })
      serverStdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (!stdout.includes('\n')) {
          return
        }
        if (options.pendingSdk && !requestedTools) {
          requestedTools = true
          stdin.write(
            JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n',
          )
          for (let index = 0; index < expectedRequests; index += 1) {
            stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                id: index + 2,
                method: 'tools/call',
                params: {
                  name: 'get-video-info',
                  arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] },
                },
              }) + '\n',
            )
          }
        } else if (options.delayedCloseFailure) {
          // Wait for initialization to confirm creation of the server with the replacement close method.
          stop()
        }
      })
      child.once('close', (code, signal) => {
        if (stoppedAt === undefined) {
          reject(new Error(`Server exited before the shutdown request. ${stderr}`))
          return
        }
        exit = { code, signal }
        complete()
      })
      if (options.delayedCloseFailure || options.pendingSdk) {
        stdin.write(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
              protocolVersion: '2025-11-25',
              capabilities: {},
              clientInfo: { name: 'shutdown-test', version: '1.0.0' },
            },
          }) + '\n',
        )
      }
    })
  } finally {
    clearTimeout(timer)
    stdin.destroy()
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
    }
    await closed
    await httpServer?.close()
  }
}

/**
 * Parse the server's complete log output.
 *
 * @param output - Captured newline-delimited JSON text.
 * @returns The log records in emission order.
 * @throws SyntaxError if a line is not valid JSON.
 */
const parseRecords = (output: string): Record<string, unknown>[] =>
  output
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Record<string, unknown>)

describe('server shutdown', { timeout: 20_000 }, () => {
  // Route EOF and each signal through the same shutdown path and preserve the final log record.
  it.each(
    caseRows(cases.normalShutdown, {
      eof: { trigger: 'eof', reason: 'CONNECTION_CLOSED', code: 0 },
      sigint: { trigger: 'SIGINT', reason: 'SIGINT', code: 130 },
      sigterm: { trigger: 'SIGTERM', reason: 'SIGTERM', code: 143 },
    } as const),
  )('$name', async ({ data: { trigger, reason, code } }) => {
    const result = await runServer(trigger)
    expect(result.code).toBe(code)
    expect(result.signal).toBeNull()
    expect(result.stdout).toBe('')
    expect(result.stderr.endsWith('\n')).toBe(true)
    expect(parseRecords(result.stderr)).toEqual([
      expect.objectContaining({ event: 'server.starting' }),
      expect.objectContaining({ event: 'server.stopping', reason, exitCode: code }),
    ])
  })

  // When the SDK begins closing on EOF, log an asynchronous failure before logger shutdown.
  it.each(
    caseRows(cases.delayedCloseFailure, {
      eof: 'eof',
      sigterm: 'SIGTERM',
    } as const),
  )('$name', async ({ data: trigger }) => {
    const result = await runServer(trigger, { delayedCloseFailure: true })
    expect(result.code).toBe(trigger === 'eof' ? 0 : 143)
    expect(result.signal).toBeNull()
    expect(result.stderr.endsWith('\n')).toBe(true)
    expect(parseRecords(result.stderr).map((record) => record.event)).toEqual([
      'server.starting',
      'server.stopping',
      'mcp.runtime_failed',
    ])
    expect(parseRecords(result.stderr)[2]).toMatchObject({
      source: {
        file: expect.stringMatching(/(?:^|\/)src\/runtime\/runStdioServer\.ts$/) as unknown,
        line: expect.any(Number) as unknown,
        column: expect.any(Number) as unknown,
      },
      stack: expect.stringContaining('src/runtime/runStdioServer.ts:') as unknown,
      error: {
        name: 'MCP_RUNTIME_ERROR',
        code: 9002,
        stack: expect.stringContaining('src/runtime/runStdioServer.ts:') as unknown,
        externalCause: { name: 'Error' },
      },
    })
    expect(result.stderr).not.toContain('Delayed close failure')
  })

  // Abort the SDK's active request to the local HTTP server when the connection closes.
  it.each(
    caseRows(cases.sdkRequestCancellation, {
      eof: { trigger: 'eof', code: 0 },
      sigint: { trigger: 'SIGINT', code: 130 },
      sigterm: { trigger: 'SIGTERM', code: 143 },
    } as const),
  )('$name', async ({ data: { trigger, code } }) => {
    const result = await runServer(trigger, { pendingSdk: 'http' })
    const records = parseRecords(result.stderr)
    const stoppingIndex = records.findIndex((record) => record.event === 'server.stopping')
    const apiCompletions = records.filter((record) => record.event === 'youtube.request.completed')
    const toolCompletions = records.filter((record) => record.event === 'tool.completed')

    expect(result.code).toBe(code)
    expect(result.signal).toBeNull()
    expect(result.httpRequestCount).toBe(1)
    expect(result.httpConnectionClosed).toBe(true)
    expect(result.stderr.endsWith('\n')).toBe(true)
    expect(parseRecords(result.stdout).map((record) => record.id)).toEqual([1])
    expect(stoppingIndex).toBeGreaterThanOrEqual(0)
    expect(records.filter((record) => record.event === 'mcp.runtime_failed')).toEqual([])
    expect(apiCompletions).toHaveLength(1)
    expect(toolCompletions).toHaveLength(1)
    expect(apiCompletions[0]).toMatchObject({ outcome: 'cancelled' })
    expect(toolCompletions[0]).toMatchObject({ outcome: 'cancelled' })
    expect(toolCompletions[0]?.logContextId).toBe(apiCompletions[0]?.logContextId)
    expect(records.indexOf(apiCompletions[0]!)).toBeGreaterThan(stoppingIndex)
    expect(records.indexOf(toolCompletions[0]!)).toBeGreaterThan(
      records.indexOf(apiCompletions[0]!),
    )
  })

  // Delay rejection after cancellation and verify shutdown waits for every tool to log cancellation.
  it.each(
    caseRows(cases.delayedToolCancellation, {
      eof: { trigger: 'eof', code: 0 },
      sigint: { trigger: 'SIGINT', code: 130 },
      sigterm: { trigger: 'SIGTERM', code: 143 },
    } as const),
  )('$name', async ({ data: { trigger, code } }) => {
    const result = await runServer(trigger, { pendingSdk: 'delayed' })
    const records = parseRecords(result.stderr)
    const stoppingIndex = records.findIndex((record) => record.event === 'server.stopping')
    const apiCompletions = records.filter((record) => record.event === 'youtube.request.completed')
    const toolCompletions = records.filter((record) => record.event === 'tool.completed')

    expect(result.code).toBe(code)
    expect(result.signal).toBeNull()
    expect(result.stderr.endsWith('\n')).toBe(true)
    // After disconnection only the initialization response remains. The tool response cannot be sent.
    expect(parseRecords(result.stdout).map((record) => record.id)).toEqual([1])
    expect(stoppingIndex).toBeGreaterThanOrEqual(0)
    expect(records.filter((record) => record.event === 'mcp.runtime_failed')).toEqual([])
    expect(apiCompletions).toHaveLength(2)
    expect(toolCompletions).toHaveLength(2)
    expect(new Set(toolCompletions.map((record) => record.logContextId)).size).toBe(2)

    for (const tool of toolCompletions) {
      const api = apiCompletions.find((record) => record.logContextId === tool.logContextId)
      expect(api).toMatchObject({ outcome: 'cancelled' })
      expect(tool).toMatchObject({ outcome: 'cancelled' })
      expect(records.findIndex((record) => record === api)).toBeGreaterThan(stoppingIndex)
      expect(records.indexOf(tool)).toBeGreaterThan(records.findIndex((record) => record === api))
    }
  })

  // Stop waiting at the deadline even when a tool ignores cancellation and other I/O remains active.
  it(caseTitle(cases.pendingToolDeadline), async () => {
    const result = await runServer('eof', { pendingSdk: 'stalled', keepAlive: true })
    const records = parseRecords(result.stderr)

    expect(result.code).toBe(0)
    expect(result.signal).toBeNull()
    expect(result.elapsedMs).toBeGreaterThanOrEqual(900)
    expect(result.elapsedMs).toBeLessThan(3_000)
    expect(records.map((record) => record.event)).toEqual([
      'server.starting',
      'tool.started',
      'youtube.request.started',
      'server.stopping',
    ])
  })

  // Enforce the shared one-second shutdown deadline while other I/O remains active.
  it(caseTitle(cases.shutdownDeadline), async () => {
    const result = await runServer('eof', { keepAlive: true })
    expect(result.code).toBe(0)
    expect(result.signal).toBeNull()
    expect(result.elapsedMs).toBeGreaterThanOrEqual(900)
    expect(result.elapsedMs).toBeLessThan(3_000)
  })

  // Give an existing failure exit code precedence over normal and signal defaults.
  it.each(
    caseRows(cases.existingExitCode, {
      eof: 'eof',
      sigterm: 'SIGTERM',
    } as const),
  )('$name', async ({ data: trigger }) => {
    const result = await runServer(trigger, { exitCode: 23 })

    expect(result.code).toBe(23)
    expect(result.signal).toBeNull()
    expect(parseRecords(result.stderr)[1]).toMatchObject({
      event: 'server.stopping',
      reason: trigger === 'eof' ? 'CONNECTION_CLOSED' : 'SIGTERM',
      exitCode: 23,
    })
  })

  // Delay EOF cleanup until SIGINT arrives and preserve the first shutdown reason and exit code.
  it(caseTitle(cases.firstShutdownReason), async () => {
    const result = await runServer('eof', { delayedCloseFailure: true, repeatShutdown: true })
    const stopping = parseRecords(result.stderr).filter(
      (record) => record.event === 'server.stopping',
    )

    expect(result.code).toBe(0)
    expect(result.signal).toBeNull()
    expect(result.repeatedSignalReceived).toBe(true)
    expect(stopping).toEqual([
      expect.objectContaining({ reason: 'CONNECTION_CLOSED', exitCode: 0 }),
    ])
  })

  // Log client creation failure as a structured startup error and stop on either transport.
  it.each(
    caseRows(cases.clientCreationFailure, {
      stdio: 'stdio',
      http: 'http',
    } as const),
  )('$name', async ({ data: transport }) => {
    const child = spawn(process.execPath, ['--enable-source-maps', fileURLToPath(fixtureUrl)], {
      cwd: projectRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NODE_OPTIONS: '',
        LOG_LEVEL: 'info',
        YOUTUBE_API_KEY: 'test-api-key',
        SHUTDOWN_TEST_CLIENT_FAILURE: transport,
      },
    })
    const hangTimer = setTimeout(() => child.kill('SIGKILL'), 15_000)
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr += chunk
    })

    const [code, signal] = (await once(child, 'close')) as [number | null, NodeJS.Signals | null]
    clearTimeout(hangTimer)

    expect(code).toBe(1)
    expect(signal).toBeNull()
    const records = parseRecords(stderr)
    expect(records.map((record) => record.event)).toEqual([
      'server.startup_failed',
      'server.stopping',
    ])
    expect(records[0]).toMatchObject({
      error: { name: 'UNEXPECTED_ERROR', code: 9001, externalCause: { name: 'Error' } },
    })
    expect(records[1]).toMatchObject({ reason: 'STARTUP_ERROR', exitCode: 1 })
    expect(stderr).not.toContain('private-client-failure')
  })

  // Record an uncaught failure without exposing cause details and use the common shutdown path.
  it.each(
    caseRows(cases.uncaughtFailure, {
      exception: 'exception',
      rejection: 'rejection',
    } as const),
  )('$name', async ({ data: failure }) => {
    const child = spawn(
      process.execPath,
      ['--enable-source-maps', '--import', fixtureUrl, fileURLToPath(serverUrl)],
      {
        cwd: projectRoot,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          NODE_OPTIONS: '',
          LOG_LEVEL: 'info',
          YOUTUBE_API_KEY: 'test-api-key',
          SHUTDOWN_TEST_UNCAUGHT_FAILURE: failure,
        },
      },
    )
    const hangTimer = setTimeout(() => child.kill('SIGKILL'), 15_000)
    let stderr = ''
    let signaled = false
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr += chunk
      // The uncaught-failure handler is installed by the time startup emits its log.
      if (!signaled && stderr.includes('"event":"server.starting"')) {
        signaled = true
        child.kill('SIGUSR2')
      }
    })

    const [code, signal] = (await once(child, 'close')) as [number | null, NodeJS.Signals | null]
    clearTimeout(hangTimer)

    expect(code).toBe(1)
    expect(signal).toBeNull()
    const records = parseRecords(stderr)
    expect(records.map((record) => record.event)).toEqual([
      'server.starting',
      'server.runtime_failed',
      'server.stopping',
    ])
    expect(records[1]).toMatchObject({
      error: { name: 'UNEXPECTED_ERROR', code: 9001, externalCause: { name: 'Error' } },
    })
    expect(records[2]).toMatchObject({ reason: 'UNEXPECTED_ERROR', exitCode: 1 })
    expect(stderr).not.toContain('private-uncaught-failure')
  })
})
