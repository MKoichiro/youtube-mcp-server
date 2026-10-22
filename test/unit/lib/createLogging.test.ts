import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { createLogging, type LoggingOptions } from '../../../lib/logger/index.ts'
import { createLoggingSuite } from '../../cases/unit/lib/createLogging.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = createLoggingSuite.cases

class Destination extends EventEmitter {
  end = vi.fn<() => void>()
  destroy = vi.fn(() => this.emit('close'))
}

const mocks = vi.hoisted(() => ({
  destination: vi.fn(),
  pino: vi.fn(),
}))

vi.mock('pino', () => ({
  default: Object.assign(mocks.pino, { destination: mocks.destination }),
}))

const createPinoLogger = () => ({
  trace: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
  isLevelEnabled: vi.fn(() => true),
})

// アプリの環境変数やエラー分類を知らない利用側を，テスト内の設定として用意する．
const createConfig = (name: string) => ({
  levels: ['info'] as const,
  readOptions: vi.fn((): LoggingOptions<'info'> => ({
    level: 'info',
    base: { name },
    redactValues: [],
    maxBufferBytes: 1024,
    maxRetries: 1,
  })),
  formatRecord: vi.fn((event: string, fields?: { label: string }) => ({
    message: `${name}: ${event}`,
    fields: { label: fields?.label },
  })),
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe('createLogging', () => {
  // 初回ログの直前まで設定取得を遅らせ，その後は同じ設定と出力先を使用する．
  it(caseTitle(cases.lazyConfiguration), () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const config = createConfig('original')
    const logging = createLogging(config)

    expect(config.readOptions).not.toHaveBeenCalled()
    expect(mocks.destination).not.toHaveBeenCalled()
    expect(config.formatRecord).not.toHaveBeenCalled()

    config.readOptions.mockReturnValue({
      level: 'info',
      base: { name: 'configured-before-first-log' },
      redactValues: [],
      maxBufferBytes: 2048,
      maxRetries: 2,
    })
    const fields = { label: 'job-1' }
    logging.logger.info('first', fields)
    logging.logger.info('second')

    expect(config.readOptions).toHaveBeenCalledOnce()
    expect(mocks.destination).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ maxLength: 2048 }),
    )
    expect(mocks.pino).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ level: 'info', base: { name: 'configured-before-first-log' } }),
      destination,
    )
    expect(config.formatRecord).toHaveBeenNthCalledWith(1, 'first', fields)
    expect(config.formatRecord).toHaveBeenNthCalledWith(2, 'second', undefined)
    expect(pinoLogger.info).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ event: 'first', label: 'job-1' }),
      'original: first',
    )
    logging.abortLogging()
  })

  // アプリが現在公開していない trace を含め，渡した一覧だけが公開メソッドと型に反映される．
  // 変換関数が予約項目を返しても，イベント名と利用箇所は基盤が取得したものを使う．
  it(caseTitle(cases.customLevelsAndCallsite), () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const logging = createLogging({
      levels: ['trace', 'error'] as const,
      readOptions: (): LoggingOptions<'trace' | 'error'> => ({
        level: 'trace',
        base: { name: 'worker' },
        redactValues: [],
        maxBufferBytes: 1024,
        maxRetries: 1,
      }),
      formatRecord: (event: string, fields?: { jobId: number }) => ({
        message: `Job ${fields?.jobId}: ${event}`,
        fields: { jobId: fields?.jobId, event: 'replaced', source: 'replaced', stack: 'replaced' },
      }),
    })

    expectTypeOf<keyof typeof logging.logger>().toEqualTypeOf<'trace' | 'error'>()
    expect(Object.keys(logging.logger)).toEqual(['trace', 'error'])

    function loggingOrigin(): void {
      logging.logger.trace('job.started', { jobId: 7 })
      logging.logger.error('job.failed', { jobId: 7 })
    }
    loggingOrigin()

    expect(pinoLogger.trace).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        event: 'job.started',
        jobId: 7,
        source: expect.objectContaining({
          file: expect.stringContaining('test/unit/lib/createLogging.test.ts') as unknown,
          function: 'loggingOrigin',
        }) as unknown,
        stack: expect.stringMatching(/^Log: job\.started\n\s+at loggingOrigin \(/) as unknown,
      }),
      'Job 7: job.started',
    )
    expect(pinoLogger.error).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: 'job.failed', jobId: 7 }),
      'Job 7: job.failed',
    )
    expect(pinoLogger.info).not.toHaveBeenCalled()
    logging.abortLogging()
  })

  // 最低レベルの設定から公開メソッドの型を広げず，levels の一覧だけを基準にする．
  // 型エラーの期待と expectTypeOf の検証は，Vitest の実行とは別に typecheck が行う．
  it(caseTitle(cases.levelInference), () => {
    const readOptions = vi.fn((): LoggingOptions<'error'> => ({
      level: 'error',
      base: {},
      redactValues: [],
      maxBufferBytes: 1024,
      maxRetries: 1,
    }))
    const logging = createLogging({
      levels: ['info'] as const,
      // @ts-expect-error -- 一覧にない最低レベルから，公開メソッドの型を拡張しない．
      readOptions,
      formatRecord: (event: string) => ({ fields: {}, message: event }),
    })

    expectTypeOf<keyof typeof logging.logger>().toEqualTypeOf<'info'>()
    expect(Object.keys(logging.logger)).toEqual(['info'])
    expect(readOptions).not.toHaveBeenCalled()
    logging.abortLogging()
  })

  // 正常終了・明示的中断・出力障害を別々に再現し，停止状態が別インスタンスへ波及しないことを確認する．
  it.each(
    caseRows(cases.instanceIsolation, {
      shutdown: 'shutdown',
      abort: 'abort',
      error: 'error',
    } as const),
  )('$name', async ({ data: stop }) => {
    const firstDestination = new Destination()
    const secondDestination = new Destination()
    const firstPinoLogger = createPinoLogger()
    const secondPinoLogger = createPinoLogger()
    mocks.destination.mockReturnValueOnce(firstDestination).mockReturnValueOnce(secondDestination)
    mocks.pino.mockReturnValueOnce(firstPinoLogger).mockReturnValueOnce(secondPinoLogger)
    const first = createLogging(createConfig('first'))
    const second = createLogging(createConfig('second'))
    first.logger.info('first.before')
    second.logger.info('second.before')

    let pending: Promise<void> | undefined
    if (stop === 'shutdown') {
      pending = first.shutdownLogging()
      expect(first.shutdownLogging()).toBe(pending)
      expect(firstDestination.end).toHaveBeenCalledOnce()
    } else if (stop === 'abort') {
      first.abortLogging()
    } else {
      firstDestination.emit('error', new Error('Destination failed'))
    }

    first.logger.info('first.after')
    second.logger.info('second.after')
    expect(firstPinoLogger.info).toHaveBeenCalledOnce()
    expect(secondPinoLogger.info).toHaveBeenCalledTimes(2)
    expect(secondDestination.end).not.toHaveBeenCalled()
    expect(secondDestination.destroy).not.toHaveBeenCalled()
    expect(mocks.destination).toHaveBeenCalledTimes(2)

    // 正常終了の場合は，片方の終了待ちが残っていても他方が記録を続けられる．
    firstDestination.emit('finish')
    await pending
    second.logger.info('second.after-first-finished')
    expect(secondPinoLogger.info).toHaveBeenCalledTimes(3)
    second.abortLogging()
    await Promise.all([first.shutdownLogging(), second.shutdownLogging()])
  })

  // 設定取得の失敗は初期化失敗として扱い，再取得や別ロガーの停止を引き起こさない．
  it(caseTitle(cases.configurationFailure), async () => {
    const brokenConfig = createConfig('broken')
    brokenConfig.readOptions.mockImplementation(() => {
      throw new Error('Cannot load settings')
    })
    const broken = createLogging(brokenConfig)
    const healthyConfig = createConfig('healthy')
    const healthy = createLogging(healthyConfig)
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)

    expect(() => broken.logger.info('broken.first')).not.toThrow()
    broken.logger.info('broken.second')
    await broken.shutdownLogging()
    healthy.logger.info('healthy.first')

    expect(brokenConfig.readOptions).toHaveBeenCalledOnce()
    expect(brokenConfig.formatRecord).not.toHaveBeenCalled()
    expect(healthyConfig.readOptions).toHaveBeenCalledOnce()
    expect(mocks.destination).toHaveBeenCalledOnce()
    expect(pinoLogger.info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: 'healthy.first' }),
      'healthy: healthy.first',
    )
    healthy.abortLogging()
  })
})
