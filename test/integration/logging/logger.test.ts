import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { SERVER_INFO } from '#src/serverInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { loggingSuite } from '#test/cases/integration/logging/logger'

// 子プロセスの起動・読込・処理・終了を含む，ハング検出用の期限．
const LOGGING_CHILD_TIMEOUT_MS = 15_000
// 停止・出力回収・失敗報告の猶予を加えた，テスト全体の期限．
const LOGGING_TEST_TIMEOUT_MS = LOGGING_CHILD_TIMEOUT_MS + 5_000

const cases = loggingSuite.cases

const fixturesUrl = new URL('../../fixtures/logging/', import.meta.url)

/** 実際の Pino と pipe で出力と終了を確認する．pauseStderr は読み手の停滞を再現する． */
const runChild = async (
  fixture: string,
  { args = [], pauseStderr = false }: { args?: readonly string[]; pauseStderr?: boolean } = {},
): Promise<{ code: number | null; stdout: string; stderr: string }> => {
  const fixturePath = fileURLToPath(new URL(fixture, fixturesUrl))
  // fixture はソースの TypeScript を直接実行し，製品コードも同じソースへ解決する．
  const child = spawn(process.execPath, ['--conditions=development', fixturePath, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NODE_OPTIONS: '', LOG_LEVEL: 'info', YOUTUBE_API_KEY: '' },
  })
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
  let stdout = ''
  let stderr = ''
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    try {
      return await new Promise<{ code: number | null; stdout: string; stderr: string }>(
        (resolve, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Logging child did not exit within ${LOGGING_CHILD_TIMEOUT_MS} ms.`))
          }, LOGGING_CHILD_TIMEOUT_MS)
          child.stdout.setEncoding('utf8')
          child.stderr.setEncoding('utf8')
          child.stdout.on('data', (chunk: string) => {
            stdout += chunk
            if (pauseStderr && stdout.includes('responsive\n')) {
              child.stderr.resume()
            }
          })
          child.stderr.on('data', (chunk: string) => {
            stderr += chunk
          })
          if (pauseStderr) {
            child.stderr.pause()
          }
          child.once('error', reject)
          child.once('close', (code) => resolve({ code, stdout, stderr }))
        },
      )
    } finally {
      clearTimeout(timer)
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL')
      }
      // 読み取りを止めた試験でも，残りの出力を回収してから close を待つ．
      child.stderr.resume()
      await closed
    }
  } catch (cause) {
    // close 後の出力を添えるため，後始末が完了してからエラーを組み立てる．
    const message = cause instanceof Error ? cause.message : String(cause)
    throw new Error(
      `Logging child ${fixture} failed: ${message}\nstdout:\n${stdout}\nstderr:\n${stderr}`,
      { cause },
    )
  }
}

const parseRecords = (output: string): unknown[] =>
  output
    .trim()
    .split('\n')
    .map((line): unknown => JSON.parse(line))

// 子プロセスの期限に加え，停止・出力回収・失敗報告の時間を確保する．
describe('Pino output', { timeout: LOGGING_TEST_TIMEOUT_MS }, () => {
  // 実際の子プロセスで出力先・レベル・サーバー情報を調べ，MCP 用の stdout を汚さないことを確認する．
  it(caseTitle(cases.jsonOutput), async () => {
    const result = await runChild('jsonOutput.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    expect(records[0]).toMatchObject({
      name: SERVER_INFO.NAME,
      serverVersion: SERVER_INFO.VERSION,
      pid: expect.any(Number) as unknown,
      time: expect.any(Number) as unknown,
      level: 30,
      event: 'tool.completed',
      msg: 'tool.completed',
      logContextId: expect.any(String) as unknown,
      toolName: 'get-video-info',
      outcome: 'success',
      durationMs: 12,
    })
    expect(records[1]).toMatchObject({ event: 'server.stopping', exitCode: 0 })
    expect(records[1]).not.toHaveProperty('logContextId')
    expect(records[1]).not.toHaveProperty('toolName')
  })

  // 例外の生成とログ発行を別関数に置き，二種類の位置を保ちつつ外部原因の本文を非公開にすることを確認する．
  it(caseTitle(cases.callsitesAndCauses), async () => {
    const result = await runChild('callsitesAndCauses.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    expect(records[0]).toMatchObject({
      level: 30,
      event: 'normal.completed',
      msg: 'Processed 3 items.',
      variables: { count: 3 },
      source: {
        file: expect.stringContaining('callsitesAndCauses.ts') as unknown,
        line: expect.any(Number) as unknown,
        column: expect.any(Number) as unknown,
        function: 'normalOrigin',
      },
      stack: expect.stringMatching(/^Log: normal\.completed\n\s+at normalOrigin \(/) as unknown,
    })
    expect(records[1]).toMatchObject({
      level: 50,
      event: 'request.failed',
      msg: 'Request 7 failed.',
      variables: { requestId: 7 },
      source: {
        file: expect.stringContaining('callsitesAndCauses.ts') as unknown,
        function: 'loggingOrigin',
      },
      stack: expect.stringMatching(/^Log: request\.failed\n\s+at loggingOrigin \(/) as unknown,
      error: {
        name: 'YOUTUBE_NETWORK_ERROR',
        code: 3002,
        message: 'Failed to complete the YouTube API request.',
        stack: expect.stringContaining('errorOrigin') as unknown,
        externalCause: { name: 'TypeError', code: 'VENDOR_CONNECT_17' },
      },
    })
    expect(result.stderr).not.toContain('private vendor message')
    expect(result.stderr).not.toContain('causeOrigin')
  })

  // 四つのメソッドを実際に呼び，エラーの推奨レベルが出力レベルを上書きしないことを確認する．
  it(caseTitle(cases.explicitMethodLevels), async () => {
    const result = await runChild('explicitMethodLevels.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(parseRecords(result.stderr)).toEqual([
      expect.objectContaining({ event: 'debug.record', level: 20 }),
      expect.objectContaining({ event: 'info.record', level: 30 }),
      expect.objectContaining({ event: 'warn.record', level: 40 }),
      expect.objectContaining({ event: 'error.record', level: 50 }),
    ])
  })

  // AppError を実際に JSON 化し，公開メッセージ・変数・原因の要約を契約した場所へ記録することを確認する．
  it(caseTitle(cases.applicationErrorSerialization), async () => {
    const result = await runChild('applicationErrorSerialization.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toEqual([
      expect.objectContaining({
        level: 40,
        event: 'tool.completed',
        outcome: 'failure',
        msg: 'YouTube API returned HTTP 403.',
        variables: { httpStatus: 403 },
        source: expect.objectContaining({
          file: expect.stringContaining('applicationErrorSerialization.ts') as unknown,
        }) as unknown,
        stack: expect.any(String) as unknown,
        error: {
          name: 'YOUTUBE_HTTP_ERROR',
          code: 3003,
          message: 'YouTube API returned HTTP 403.',
          stack: expect.any(String) as unknown,
          externalCause: { name: 'Error', code: 'VENDOR_DENIED' },
        },
      }),
    ])
    expect(records[0]).not.toHaveProperty('errorName')
    expect(records[0]).not.toHaveProperty('errorCode')
    expect(result.stderr).not.toContain('private vendor denial')
  })

  // 想定内外の失敗に同じ循環原因を渡し，分類にかかわらず秘密情報を除外し処理を完了することを確認する．
  it(caseTitle(cases.circularExternalCauses), async () => {
    const result = await runChild('circularExternalCauses.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    for (const record of records) {
      expect(record).toHaveProperty('error.externalCause', {
        name: 'Error',
        code: 'VENDOR_FAILED',
        cause: { circular: true },
      })
    }
    expect(result.stderr).not.toContain('private external message')
    expect(result.stderr).not.toContain('private response body')
  })

  // 引用符とバックスラッシュを含むキーを使い，JSON を壊さず値を伏せ，元の例外は変更しないことを確認する．
  it(caseTitle(cases.apiKeyMasking), async () => {
    // JSON のエスケープを要する文字を含め，伏字化後も一行の JSON として読めることを確認する．
    const secret = 'LOGGER_"KEY\\123456'
    const result = await runChild('apiKeyMasking.ts', { args: [secret] })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).not.toContain(secret)
    expect(result.stderr).not.toContain(JSON.stringify(secret).slice(1, -1))
    expect(parseRecords(result.stderr)).toEqual([
      expect.objectContaining({
        event: 'request.failed',
        msg: 'Failed with [Redacted].',
        variables: { credential: '[Redacted]', nested: { key: '[Redacted]' } },
        error: expect.objectContaining({
          message: 'Failed with [Redacted].',
          stack: expect.stringContaining('Failed with [Redacted].') as unknown,
          externalCause: { name: 'Error', code: '[Redacted]' },
        }) as unknown,
      }),
    ])
  })

  // 子プロセスの stderr 読み取りを止め，キュー上限を守りながら stdout の別処理が進むことを確認する．
  it(caseTitle(cases.boundedStderrQueue), async () => {
    const result = await runChild('boundedStderrQueue.ts', { pauseStderr: true })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('responsive\n')
    const records = parseRecords(result.stderr)
    expect(records.length).toBeGreaterThan(0)
    expect(records.length).toBeLessThan(2000)
    expect(Buffer.byteLength(result.stderr)).toBeLessThanOrEqual(256 * 1024)
    expect(result.stderr).toMatch(/\n$/)

    // 先に受け付けたレコードが，多バイト文字を含め元の内容と順序を保つことを確認する．
    for (const [index, record] of records.entries()) {
      const expectedMessage = '日'.repeat(1000) + index
      expect(record).toMatchObject({ event: expectedMessage, msg: expectedMessage })
    }
  })

  // ログの終了直後に stderr へ直接書き込み，ロガーが共有ファイル記述子を閉じないことを確認する．
  it(caseTitle(cases.sharedStderrLifetime), async () => {
    const result = await runChild('sharedStderrLifetime.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('"event":"before"')
    expect(result.stderr).toMatch(/stderr remains open\n$/)
  })

  // 実際の非同期書き込みを失敗させ，回復可能な回数と停止すべき障害の境界を確認する．
  it.each(
    caseRows(cases.shutdownWriteFailures, {
      eagainRecovered: { code: 'EAGAIN', failures: 3, retained: true },
      ebusyRecovered: { code: 'EBUSY', failures: 3, retained: true },
      retryLimitExceeded: {
        code: 'EAGAIN',
        failures: 4,
        retained: false,
      },
      epipeStopped: { code: 'EPIPE', failures: 1, retained: false },
    }),
  )('$name', async ({ data: { code, failures, retained } }) => {
    const result = await runChild('shutdownWriteFailures.ts', { args: [code, String(failures)] })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    if (retained) {
      expect(parseRecords(result.stderr)).toEqual([expect.objectContaining({ event: 'pending' })])
    } else {
      expect(result.stderr).toBe('')
    }
  })
})
