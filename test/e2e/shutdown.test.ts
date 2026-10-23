import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { shutdownSuite } from '#test/cases/e2e/shutdown'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { YTF } from '#test/fixtures/youtube'

const cases = shutdownSuite.cases

const projectRoot = fileURLToPath(new URL('../../', import.meta.url))
const serverUrl = new URL('../../dist/src/index.js', import.meta.url)
const fixtureUrl = new URL('../fixtures/shutdownBootstrap.ts', import.meta.url).href
type Trigger = 'eof' | 'SIGINT' | 'SIGTERM'

/** 実 SDK と logger を起動し，終了要求後の stderr と終了コードを回収する． */
const runServer = async (
  trigger: Trigger,
  options: {
    delayedCloseFailure?: boolean
    keepAlive?: boolean
    exitCode?: number
    repeatShutdown?: boolean
    pendingFetch?: 'delayed' | 'stalled'
  } = {},
) => {
  const usesIpc = options.repeatShutdown || options.pendingFetch !== undefined
  const expectedFetches = options.pendingFetch === 'delayed' ? 2 : 1
  const child = spawn(
    process.execPath,
    ['--enable-source-maps', '--import', fixtureUrl, fileURLToPath(serverUrl)],
    {
      cwd: projectRoot,
      stdio: ['pipe', 'pipe', 'pipe', usesIpc ? 'ipc' : 'ignore'],
      env: {
        ...process.env,
        NODE_OPTIONS: '',
        LOG_LEVEL: options.pendingFetch ? 'debug' : 'info',
        YOUTUBE_API_KEY: 'test-api-key',
        // 親環境の試験条件を引き継がず，各ケースの指定で必ず上書きする．
        SHUTDOWN_TEST_EXIT_CODE: options.exitCode?.toString() ?? '',
        SHUTDOWN_TEST_KEEP_ALIVE: options.keepAlive ? '1' : '0',
        SHUTDOWN_TEST_DELAYED_CLOSE_FAILURE: options.delayedCloseFailure ? '1' : '0',
        SHUTDOWN_TEST_REPEAT_SHUTDOWN: options.repeatShutdown ? '1' : '0',
        SHUTDOWN_TEST_FETCH_MODE: options.pendingFetch ?? '',
      },
    },
  )
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
  // IPC を加えた stdio は型定義上 nullable になるため，pipe を確認した参照を以後使う．
  const { stdin, stdout: serverStdout, stderr: serverStderr } = child
  if (stdin === null || serverStdout === null || serverStderr === null) {
    child.kill('SIGKILL')
    await closed
    throw new Error('Expected piped stdin, stdout, and stderr for the test server.')
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  let stderr = ''
  let stdout = ''
  let stoppedAt: number | undefined
  let repeatedShutdown = false
  let repeatedSignalReceived = false
  let startedFetches = 0
  let requestedTools = false
  let onTimeout: (() => void) | undefined
  const stop = (): void => {
    if (stoppedAt !== undefined) {
      return
    }
    stoppedAt = performance.now()
    // 起動の待機時間を終了処理へ持ち込まず，停止要求後の上限は別に計測する．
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
    }>((resolve, reject) => {
      onTimeout = () => reject(new Error(`Server did not stop. ${stderr}`))
      timer = setTimeout(() => reject(new Error(`Server did not start. ${stderr}`)), 15_000)
      child.once('error', reject)
      child.on('message', (message: unknown) => {
        if (message === 'SIGINT') {
          repeatedSignalReceived = true
        }
        if (message === 'fetch-started') {
          startedFetches += 1
          if (startedFetches === expectedFetches) {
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
        if (!options.delayedCloseFailure && !options.pendingFetch) {
          stop()
        }
      })
      serverStdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (!stdout.includes('\n')) {
          return
        }
        if (options.pendingFetch && !requestedTools) {
          requestedTools = true
          stdin.write(
            JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n',
          )
          for (let index = 0; index < expectedFetches; index += 1) {
            stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                id: index + 2,
                method: 'tools/call',
                params: { name: 'get-video-info', arguments: { video: YTF.VIDEO_ID.DEFAULT } },
              }) + '\n',
            )
          }
        } else if (options.delayedCloseFailure) {
          // initialize の応答で，close を差し替えた server の生成完了を確認する．
          stop()
        }
      })
      child.once('close', (code, signal) => {
        if (stoppedAt === undefined) {
          reject(new Error(`Server exited before the shutdown request. ${stderr}`))
          return
        }
        resolve({
          code,
          signal,
          stderr,
          stdout,
          elapsedMs: performance.now() - stoppedAt,
          repeatedSignalReceived,
        })
      })
      if (options.delayedCloseFailure || options.pendingFetch) {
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
  }
}

const parseRecords = (output: string): Record<string, unknown>[] =>
  output
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Record<string, unknown>)

describe('server shutdown', { timeout: 20_000 }, () => {
  // 正常終了：EOF と各シグナルを同じ終了経路へ接続し，最後のログを欠損させない．
  it.each(
    caseRows(cases.normalShutdown, {
      eof: { trigger: 'eof', reason: 'connection_closed', code: 0 },
      sigint: { trigger: 'SIGINT', reason: 'sigint', code: 130 },
      sigterm: { trigger: 'SIGTERM', reason: 'sigterm', code: 143 },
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

  // 回帰：SDK が EOF で先に close を開始した場合も，非同期の失敗を logger の終了前に記録する．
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
        file: expect.stringMatching(/(?:^|\/)src\/index\.ts$/) as unknown,
        line: expect.any(Number) as unknown,
        column: expect.any(Number) as unknown,
      },
      stack: expect.stringContaining('src/index.ts:') as unknown,
      error: {
        name: 'MCP_RUNTIME_ERROR',
        code: 9002,
        stack: expect.stringContaining('src/index.ts:') as unknown,
        externalCause: { name: 'Error' },
      },
    })
    expect(result.stderr).not.toContain('Delayed close failure')
  })

  // 回帰：中止の後始末が遅れても，すべての Tool が中止を記録してからログ受付を止める．
  it.each(
    caseRows(cases.delayedToolCancellation, {
      eof: { trigger: 'eof', code: 0 },
      sigint: { trigger: 'SIGINT', code: 130 },
      sigterm: { trigger: 'SIGTERM', code: 143 },
    } as const),
  )('$name', async ({ data: { trigger, code } }) => {
    const result = await runServer(trigger, { pendingFetch: 'delayed' })
    const records = parseRecords(result.stderr)
    const stoppingIndex = records.findIndex((record) => record.event === 'server.stopping')
    const apiCompletions = records.filter((record) => record.event === 'youtube.request.completed')
    const toolCompletions = records.filter((record) => record.event === 'tool.completed')

    expect(result.code).toBe(code)
    expect(result.signal).toBeNull()
    expect(result.stderr.endsWith('\n')).toBe(true)
    // 接続終了後の Tool 応答は送られず，initialize の応答だけが残る．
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

  // 終了期限：中止に応じない Tool と他の I/O が残っていても，待機を打ち切る．
  it(caseTitle(cases.pendingToolDeadline), async () => {
    const result = await runServer('eof', { pendingFetch: 'stalled', keepAlive: true })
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

  // 終了期限：他の I/O が残っていても，共通の 1 秒期限で終了する．
  it(caseTitle(cases.shutdownDeadline), async () => {
    const result = await runServer('eof', { keepAlive: true })
    expect(result.code).toBe(0)
    expect(result.signal).toBeNull()
    expect(result.elapsedMs).toBeGreaterThanOrEqual(900)
    expect(result.elapsedMs).toBeLessThan(3_000)
  })

  // 終了コード：通常終了やシグナルの既定値より，既に設定されている異常終了コードを優先する．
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
      reason: trigger === 'eof' ? 'connection_closed' : 'sigterm',
      exitCode: 23,
    })
  })

  // 重複通知：EOF の後始末を SIGINT の受信まで保留し，受信確認後も最初の終了理由とコードを保つ．
  it(caseTitle(cases.firstShutdownReason), async () => {
    const result = await runServer('eof', { delayedCloseFailure: true, repeatShutdown: true })
    const stopping = parseRecords(result.stderr).filter(
      (record) => record.event === 'server.stopping',
    )

    expect(result.code).toBe(0)
    expect(result.signal).toBeNull()
    expect(result.repeatedSignalReceived).toBe(true)
    expect(stopping).toEqual([
      expect.objectContaining({ reason: 'connection_closed', exitCode: 0 }),
    ])
  })
})
