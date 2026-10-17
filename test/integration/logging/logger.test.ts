import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { SERVER_INFO } from '../../../src/serverInfo.ts'

const loggerUrl = new URL('../../../src/lib/logger/index.ts', import.meta.url).href
const errorsUrl = new URL('../../../src/lib/result/appError.ts', import.meta.url).href
const prelude = `
import { logger, withLogContext, shutdownLogging, abortLogging } from ${JSON.stringify(loggerUrl)}
import { AppError } from ${JSON.stringify(errorsUrl)}
`

/** 実際の Pino と pipe で出力と終了を確認する．pauseStderr は読み手の停滞を再現する． */
const runChild = (
  script: string,
  pauseStderr = false,
): Promise<{ code: number | null; stdout: string; stderr: string }> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '--eval', prelude + script], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_OPTIONS: '', LOG_LEVEL: 'info', YOUTUBE_API_KEY: '' },
    })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error('Logging child did not exit within 5 seconds.'))
    }, 5_000)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk
      if (pauseStderr && stdout.includes('responsive\n')) child.stderr.resume()
    })
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
    })
    if (pauseStderr) child.stderr.pause()
    child.once('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout, stderr })
    })
  })

const parseRecords = (output: string): unknown[] =>
  output
    .trim()
    .split('\n')
    .map((line): unknown => JSON.parse(line))

describe('Pino output', () => {
  // 実際の子プロセスで出力先・レベル・サーバー情報を調べ，MCP 用の stdout を汚さないことを確認する．
  it('writes complete JSON to stderr, filters levels, and omits context outside an operation', async () => {
    const result = await runChild(`
      logger.debug('hidden')
      await withLogContext('get-video-info', async () => {
        await Promise.resolve()
        logger.info('tool.completed', { outcome: 'success', durationMs: 12 })
      })
      logger.info('server.stopping', { reason: 'connection_closed', exitCode: 0 })
      await shutdownLogging()
      logger.info('late')
    `)
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    expect(records[0]).toMatchObject({
      name: SERVER_INFO.name,
      serverVersion: SERVER_INFO.version,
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
  it('records normal callsites and application error stacks while summarizing external causes', async () => {
    const result = await runChild(`
      function normalOrigin() {
        logger.info('normal.completed', { message: 'Processed {count} items.', params: { count: 3 } })
      }
      function causeOrigin() {
        return Object.assign(new TypeError('private vendor message'), { code: 'VENDOR_CONNECT_17' })
      }
      function errorOrigin() {
        return new AppError('YOUTUBE_NETWORK_ERROR', { cause: causeOrigin() })
      }
      function loggingOrigin(error) {
        logger.error('request.failed', {
          error,
          message: 'Request {requestId} failed.',
          params: { requestId: 7 },
        })
      }
      normalOrigin()
      loggingOrigin(errorOrigin())
      await shutdownLogging()
    `)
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
        file: expect.stringContaining('[eval1]') as unknown,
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
        file: expect.stringContaining('[eval1]') as unknown,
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
  it('uses each explicit method level independently of the supplied error', async () => {
    const result = await runChild(`
      process.env.LOG_LEVEL = 'debug'
      const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 } })
      logger.debug('debug.record')
      logger.info('info.record', { error })
      logger.warn('warn.record', { error: new AppError('UNEXPECTED_ERROR') })
      logger.error('error.record')
      await shutdownLogging()
    `)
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
  it('serializes application errors at the selected severity with their formatted message', async () => {
    const result = await runChild(`
      const cause = Object.assign(new Error('private vendor denial'), { code: 'VENDOR_DENIED' })
      const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 }, cause })
      logger.warn('tool.completed', { outcome: 'failure', error })
      await shutdownLogging()
    `)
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
          file: expect.stringContaining('[eval1]') as unknown,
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
  it('予期しない失敗でも外部原因の本文・stack・追加属性を漏らさず，循環を打ち切る', async () => {
    const result = await runChild(`
      const cause = Object.assign(new Error('private external message'), {
        code: 'VENDOR_FAILED',
        body: 'private response body',
      })
      cause.cause = cause
      for (const name of ['UNEXPECTED_ERROR', 'YOUTUBE_BODY_ERROR']) {
        logger.error('request.failed', { error: new AppError(name, { cause }) })
      }
      await shutdownLogging()
    `)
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
  it('masks the configured API key in messages, variables, application error stacks, and cause codes', async () => {
    // JSON のエスケープを要する文字を含め，伏字化後も一行の JSON として読めることを確認する．
    const secret = 'LOGGER_"KEY\\123456'
    const result = await runChild(`
      const secret = ${JSON.stringify(secret)}
      process.env.YOUTUBE_API_KEY = '  ' + secret + '  '
      const cause = Object.assign(new Error('private ' + secret), { code: secret })
      const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: secret }, cause })
      const originalMessage = error.message
      logger.error('request.failed', {
        error,
        message: 'Failed with {credential}.',
        params: { credential: secret, nested: { key: secret } },
      })
      await shutdownLogging()
      if (error.message !== originalMessage || cause.code !== secret) throw new Error('Error mutated')
    `)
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
          message: 'YouTube API returned HTTP [Redacted].',
          stack: expect.stringContaining('YouTube API returned HTTP [Redacted].') as unknown,
          externalCause: { name: 'Error', code: '[Redacted]' },
        }) as unknown,
      }),
    ])
  })

  // 子プロセスの stderr 読み取りを止め，キュー上限を守りながら stdout の別処理が進むことを確認する．
  it('bounds a stalled stderr queue without blocking other work', async () => {
    const result = await runChild(
      `
      for (let index = 0; index < 2000; index += 1) logger.info('日'.repeat(1000) + index)
      setImmediate(() => process.stdout.write('responsive\\n'))
      await shutdownLogging()
      `,
      true,
    )
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('responsive\n')
    const records = parseRecords(result.stderr)
    expect(records.length).toBeGreaterThan(0)
    expect(records.length).toBeLessThan(2000)
    expect(Buffer.byteLength(result.stderr)).toBeLessThanOrEqual(256 * 1024)
  })

  // ログの終了直後に stderr へ直接書き込み，ロガーが共有ファイル記述子を閉じないことを確認する．
  it('leaves stderr open after logger shutdown', async () => {
    const result = await runChild(`
      logger.info('before')
      await shutdownLogging()
      process.stderr.write('stderr remains open\\n')
    `)
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('"event":"before"')
    expect(result.stderr).toMatch(/stderr remains open\n$/)
  })

  // 実際の非同期書き込みを失敗させ，回復可能な回数と停止すべき障害の境界を確認する．
  it.each([
    { label: '再試行で回復する', code: 'EAGAIN', failures: 3, retained: true },
    { label: '再試行で回復する', code: 'EBUSY', failures: 3, retained: true },
    { label: '上限超過で出力を停止する', code: 'EAGAIN', failures: 4, retained: false },
    { label: '再試行せず出力を停止する', code: 'EPIPE', failures: 1, retained: false },
  ])(
    'handles $failures $code failures during shutdown: $label',
    async ({ code, failures, retained }) => {
      const result = await runChild(`
      const fs = (await import('node:fs')).default
      const originalWrite = fs.write
      let failures = ${failures}
      fs.write = function (fd, ...args) {
        if (fd === 2 && failures-- > 0) {
          const callback = args.at(-1)
          queueMicrotask(() => callback(Object.assign(new Error('Write failure'), { code: '${code}' })))
          return
        }
        return Reflect.apply(originalWrite, this, [fd, ...args])
      }
      logger.info('pending')
      await shutdownLogging()
      logger.info('late')
      abortLogging()
    `)
      expect(result.code).toBe(0)
      expect(result.stdout).toBe('')
      if (retained) {
        expect(parseRecords(result.stderr)).toEqual([expect.objectContaining({ event: 'pending' })])
      } else {
        expect(result.stderr).toBe('')
      }
    },
  )
})
