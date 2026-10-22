import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loggerSuite } from '../../cases/unit/logging/logger.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = loggerSuite.cases

class Destination extends EventEmitter {
  end = vi.fn<() => void>()
  destroy = vi.fn(() => this.emit('close'))
}

const mocks = vi.hoisted(() => ({
  destination: vi.fn(),
  pino: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  isLevelEnabled: vi.fn(),
}))

vi.mock('pino', async (importOriginal) => {
  const actual = await importOriginal<typeof import('pino')>()
  return {
    default: Object.assign(mocks.pino, {
      destination: mocks.destination,
      stdSerializers: actual.default.stdSerializers,
    }),
  }
})

let destination: Destination

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubEnv('LOG_LEVEL', undefined)
  destination = new Destination()
  mocks.destination.mockReturnValue(destination)
  mocks.pino.mockReturnValue(mocks)
  mocks.isLevelEnabled.mockReturnValue(true)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('logger', () => {
  // 追加の入力項目を渡し，診断用の許可された情報だけが記録され，元原因を変更しないことを確認する．
  it(caseTitle(cases.selectedFields), async () => {
    const { logger } = await import('../../../src/logging/index.ts')
    const { AppError } = await import('../../../src/result/index.ts')
    const cause = new TypeError('The upstream service rejected the request.')
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 }, cause })
    const fields = { error, outcome: 'failure' as const, durationMs: 12, secret: 'private input' }
    logger.warn('tool.completed', fields)

    expect(mocks.warn).toHaveBeenCalledOnce()
    expect(mocks.warn.mock.calls[0]?.[0]).toMatchObject({
      event: 'tool.completed',
      outcome: 'failure',
    })
    expect(mocks.warn.mock.calls[0]?.[0]).toHaveProperty('error', {
      name: 'YOUTUBE_HTTP_ERROR',
      code: 3003,
      message: error.message,
      stack: error.stack,
      externalCause: { name: 'TypeError', code: undefined, cause: undefined },
    })
    expect(mocks.warn.mock.calls[0]?.[0]).toHaveProperty('variables', { httpStatus: 403 })
    expect(error.cause).toBe(cause)
    expect(cause.message).toBe('The upstream service rejected the request.')
    expect(mocks.warn.mock.calls[0]?.[0]).not.toHaveProperty('secret')
    expect(mocks.warn.mock.calls[0]?.[1]).toBe(error.message)
    logger.error('override', { error })
    expect(mocks.error).toHaveBeenCalledOnce()
  })

  // 推奨レベルの異なる AppError を渡し，明示したログレベルが優先されることを確認する．
  it(caseTitle(cases.explicitLevel), async () => {
    const { logger } = await import('../../../src/logging/index.ts')
    const { AppError } = await import('../../../src/result/index.ts')
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 } })
    logger.info('operation.failed', { error })
    expect(mocks.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'operation.failed' }),
      'YouTube API returned HTTP 403.',
    )
    expect(mocks.warn).not.toHaveBeenCalled()
    logger.error('operation.failed')
    expect(mocks.error).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'operation.failed', error: undefined }),
      'operation.failed',
    )
  })

  // event に変数がある場合と message が空文字の場合を使い，識別子と表示用メッセージの区別を確認する．
  it(caseTitle(cases.eventFallback), async () => {
    const { logger } = await import('../../../src/logging/index.ts')
    logger.info('Processed {count} items.', { params: { count: 2 } })
    expect(mocks.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'Processed {count} items.', variables: { count: 2 } }),
      'Processed 2 items.',
    )
    logger.info('nonempty.event', { message: '' })
    expect(mocks.info.mock.calls[1]?.[1]).toBe('')
  })

  // 通常ログでも利用側の位置を追跡できるよう，source と stack がテスト内の呼び出しを指すことを確認する．
  it(caseTitle(cases.normalCallsite), async () => {
    const { logger } = await import('../../../src/logging/index.ts')
    logger.info('normal.record')
    const record = mocks.info.mock.calls[0]?.[0] as Record<string, unknown>
    expect(record.source).toMatchObject({
      file: expect.stringContaining('test/unit/logging/logger.test.ts') as unknown,
      line: expect.any(Number) as unknown,
      column: expect.any(Number) as unknown,
    })
    expect(record.stack).toEqual(expect.stringContaining('test/unit/logging/logger.test.ts'))
  })

  // 無効なレベルでは getter とスタック取得を実行せず，不要な処理や副作用が起きないことを確認する．
  it(caseTitle(cases.disabledLevel), async () => {
    const { logger } = await import('../../../src/logging/index.ts')
    mocks.isLevelEnabled.mockReturnValue(false)
    const capture = vi.spyOn(Error, 'captureStackTrace')
    const readParameter = vi.fn(() => 'unused')
    const params = Object.defineProperty({}, 'value', { enumerable: true, get: readParameter })
    logger.debug('hidden', { message: '{value}', params })
    expect(mocks.isLevelEnabled).toHaveBeenCalledWith('debug')
    expect(capture).not.toHaveBeenCalled()
    expect(readParameter).not.toHaveBeenCalled()
    expect(mocks.debug).not.toHaveBeenCalled()
  })

  // 二つの非同期処理を意図的に交差させ，異なる要求の ID と Tool 名が混ざらないことを確認する．
  it(caseTitle(cases.interleavedContext), async () => {
    const { logger, withLogContext } = await import('../../../src/logging/index.ts')
    let releaseFirst: (() => void) | undefined
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const first = withLogContext('first-tool', async () => {
      logger.info('first.started')
      await gate
      logger.info('first.completed')
    })
    await withLogContext('second-tool', async () => {
      logger.info('second.started')
      await Promise.resolve()
      logger.info('second.completed')
      releaseFirst?.()
    })
    await first
    logger.info('outside')
    const records = mocks.info.mock.calls.map((call) => call[0] as Record<string, unknown>)
    expect(records.map((record) => record.event)).toEqual([
      'first.started',
      'second.started',
      'second.completed',
      'first.completed',
      'outside',
    ])
    expect(records[0]?.logContextId).toEqual(expect.any(String))
    expect(records[0]?.logContextId).toBe(records[3]?.logContextId)
    expect(records[1]?.logContextId).toBe(records[2]?.logContextId)
    expect(records[0]?.logContextId).not.toBe(records[1]?.logContextId)
    expect(records.map((record) => record.toolName)).toEqual([
      'first-tool',
      'second-tool',
      'second-tool',
      'first-tool',
      undefined,
    ])
    expect(records[4]?.logContextId).toBeUndefined()
  })

  // 内側で例外を投げ，外側のコンテキストが復元されて処理外には残らないことを確認する．
  it(caseTitle(cases.nestedContext), async () => {
    const { logger, withLogContext } = await import('../../../src/logging/index.ts')
    const error = new Error('callback failed')
    const value = withLogContext('outer', () => {
      logger.info('outer.before')
      expect(() =>
        withLogContext('inner', () => {
          logger.info('inner')
          throw error
        }),
      ).toThrow(error)
      logger.info('outer.after')
      return 42
    })
    logger.info('outside')
    expect(value).toBe(42)
    const records = mocks.info.mock.calls.map((call) => call[0] as Record<string, unknown>)
    expect(records.map((record) => record.toolName)).toEqual(['outer', 'inner', 'outer', undefined])
    expect(records[0]?.logContextId).toBe(records[2]?.logContextId)
    expect(records[1]?.logContextId).not.toBe(records[0]?.logContextId)
    expect(records[3]?.logContextId).toBeUndefined()
  })

  // 拒否された Promise を返し，ラッパーが Promise の同一性や拒否理由を変えないことを確認する．
  it(caseTitle(cases.callbackPromise), async () => {
    const { withLogContext } = await import('../../../src/logging/index.ts')
    const reason = new Error('callback rejected')
    const promise = Promise.reject(reason)
    const returned = withLogContext('tool', () => promise)
    expect(returned).toBe(promise)
    await expect(returned).rejects.toBe(reason)
    expect(mocks.destination).not.toHaveBeenCalled()
  })

  // メッセージ変数の getter が例外を投げても，その一件だけを捨てて後続の処理を継続できることを確認する．
  it(caseTitle(cases.parameterReadFailure), async () => {
    const { logger } = await import('../../../src/logging/index.ts')
    const params = Object.defineProperty({}, 'value', {
      get() {
        throw new Error('Cannot read parameter')
      },
    })
    expect(() => logger.info('invalid', { message: '{value}', params })).not.toThrow()
    logger.info('valid')
    expect(mocks.info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: 'valid' }),
      'valid',
    )
    expect(destination.destroy).not.toHaveBeenCalled()
  })

  // 環境変数の各入力を比較し，初回の正規化とフォールバックを行った後は設定を読み直さないことを確認する．
  it.each(
    caseRows(cases.configuredLevel, {
      // 前後の空白を取り除いて有効なレベルを受け付ける．
      trimmedDebug: [' debug ', 'debug'] as const,
      // warn は指定どおり採用する．
      warn: ['warn', 'warn'] as const,
      // error は指定どおり採用する．
      error: ['error', 'error'] as const,
      // info は指定どおり採用する．
      info: ['info', 'info'] as const,
      // 未対応の文字列は info へ戻す．
      unsupported: ['invalid', 'info'] as const,
      // 大文字は小文字へ変換せず未対応として扱う．
      uppercase: ['DEBUG', 'info'] as const,
      // 空白だけの設定は info へ戻す．
      whitespace: ['   ', 'info'] as const,
      // 未設定の場合も info を使用する．
      unset: [undefined, 'info'] as const,
    }),
  )('$name', async ({ data: [value, expected] }) => {
    vi.stubEnv('LOG_LEVEL', value)
    const { logger } = await import('../../../src/logging/index.ts')
    logger.info('first')
    vi.stubEnv('LOG_LEVEL', 'error')
    logger.info('second')
    expect(mocks.pino).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ level: expected }),
      destination,
    )
  })

  // Pino の同期例外を再現し，一件の直列化失敗で出力先全体を停止しないことを確認する．
  it(caseTitle(cases.serializationFailure), async () => {
    mocks.info.mockImplementationOnce(() => {
      throw new Error('Cannot serialize')
    })
    const { logger } = await import('../../../src/logging/index.ts')
    expect(() => logger.info('invalid')).not.toThrow()
    logger.info('valid')
    expect(mocks.info).toHaveBeenCalledTimes(2)
    expect(destination.destroy).not.toHaveBeenCalled()
  })

  // 出力先の生成失敗を再現し，本処理へ例外を伝えたり繰り返し初期化したりしないことを確認する．
  it(caseTitle(cases.initializationFailure), async () => {
    mocks.destination.mockImplementation(() => {
      throw new Error('Cannot initialize')
    })
    const { logger, shutdownLogging } = await import('../../../src/logging/index.ts')
    expect(() => logger.info('first')).not.toThrow()
    logger.info('second')
    await shutdownLogging()
    expect(mocks.destination).toHaveBeenCalledOnce()
  })

  // 再試行上限・drain 後の復帰・出力障害を順に再現し，元の destroy で確実に受付を止めることを確認する．
  it(caseTitle(cases.retryAndOutputFailure), async () => {
    const { logger, shutdownLogging } = await import('../../../src/logging/index.ts')
    logger.info('first')
    const options = mocks.destination.mock.calls[0]?.[0] as { retryEAGAIN: () => boolean }
    expect([options.retryEAGAIN(), options.retryEAGAIN(), options.retryEAGAIN()]).toEqual([
      true,
      true,
      true,
    ])
    expect(options.retryEAGAIN()).toBe(false)
    destination.emit('drain')
    expect(options.retryEAGAIN()).toBe(true)
    const originalDestroy = destination.destroy
    destination.destroy = vi.fn()
    destination.emit('error', new Error('EPIPE'))
    await shutdownLogging()
    logger.info('late')
    expect(originalDestroy).toHaveBeenCalledOnce()
    expect(destination.destroy).not.toHaveBeenCalled()
    expect(options.retryEAGAIN()).toBe(false)
    expect(mocks.info).toHaveBeenCalledOnce()
  })
})

describe('logging shutdown', () => {
  // finish を遅らせ，終了要求が新規記録を停止しつつ未出力ログの完了を待つことを確認する．
  it(caseTitle(cases.shutdownFinish), async () => {
    const { logger, shutdownLogging } = await import('../../../src/logging/index.ts')
    logger.info('before')
    const pending = shutdownLogging()
    expect(shutdownLogging()).toBe(pending)
    let finished = false
    void pending.then(() => {
      finished = true
    })
    await Promise.resolve()
    expect(finished).toBe(false)
    logger.info('after')
    destination.emit('finish')
    await pending
    expect(finished).toBe(true)
    expect(mocks.info).toHaveBeenCalledOnce()
    expect(destination.end).toHaveBeenCalledOnce()
  })

  // 破棄処理自体が失敗しても，終了待ちが残らず重複破棄もしないことを確認する．
  it(caseTitle(cases.abortDestroyFailure), async () => {
    const { logger, shutdownLogging, abortLogging } = await import('../../../src/logging/index.ts')
    logger.info('before')
    destination.destroy.mockImplementation(() => {
      throw new Error('Cannot destroy')
    })
    const pending = shutdownLogging()
    expect(() => abortLogging()).not.toThrow()
    abortLogging()
    await pending
    expect(destination.destroy).toHaveBeenCalledOnce()
  })

  // end の例外を再現し，受付と出力先を停止して終了待ちを解消することを確認する．
  it(caseTitle(cases.shutdownEndFailure), async () => {
    const { logger, shutdownLogging } = await import('../../../src/logging/index.ts')
    logger.info('before')
    destination.end.mockImplementation(() => {
      throw new Error('Cannot end')
    })
    await expect(shutdownLogging()).resolves.toBeUndefined()
    logger.info('after')
    expect(destination.destroy).toHaveBeenCalledOnce()
    expect(mocks.info).toHaveBeenCalledOnce()
  })

  // finish の代わりに close を通知し，出力先が閉じた場合にも終了待ちを解消することを確認する．
  it(caseTitle(cases.shutdownClose), async () => {
    const { logger, shutdownLogging } = await import('../../../src/logging/index.ts')
    logger.info('before')
    const pending = shutdownLogging()
    destination.emit('close')
    await pending
    logger.info('after')
    expect(mocks.info).toHaveBeenCalledOnce()
  })

  // 初回ログより前に中断し，終了後の呼び出しから出力先が新規生成されないことを確認する．
  it(caseTitle(cases.abortBeforeInitialization), async () => {
    const { logger, abortLogging, shutdownLogging } = await import('../../../src/logging/index.ts')
    abortLogging()
    abortLogging()
    logger.info('late')
    await shutdownLogging()
    expect(mocks.destination).not.toHaveBeenCalled()
  })

  // 初回ログより前に正常終了し，終了後のログから初期化されないことを確認する．
  it(caseTitle(cases.shutdownBeforeInitialization), async () => {
    const { logger, shutdownLogging } = await import('../../../src/logging/index.ts')
    await shutdownLogging()
    logger.info('late')
    expect(mocks.destination).not.toHaveBeenCalled()
  })
})
