import { EventEmitter } from 'node:events'

import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

import { createLogging, type LoggingOptions } from '#lib/logger/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createLoggingSuite } from '#test/cases/unit/lib/logger/createLogging'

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

/**
 * Creates a Pino stand-in with enabled log levels.
 *
 * @returns Spies for the expected log methods and level check.
 */
const createPinoLogger = () => ({
  trace: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
  isLevelEnabled: vi.fn(() => true),
})

/**
 * Creates a logging configuration identifiable by name in formatted messages.
 * Configure a test consumer independent of the application's environment variables and error categories.
 *
 * @param name - Value used in base fields and the message prefix.
 * @returns An info-level configuration with option and formatting spies.
 */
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
  // Defer configuration until the first log, then reuse the configuration and destination.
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

  // Expose only configured methods and types, including trace for this test consumer.
  // Retain the recorded event name and source location even if the converter returns reserved fields.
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

    /**
     * Emits two test events from a known call site.
     *
     * @returns No value.
     */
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
          file: expect.stringContaining('test/unit/lib/logger/createLogging.test.ts') as unknown,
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

  // Infer public method types solely from levels, independently of the minimum level.
  // The typecheck command checks expected type errors and expectTypeOf assertions separately from Vitest.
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
      // @ts-expect-error -- A minimum level outside the list cannot expand the public method type.
      readOptions,
      formatRecord: (event: string) => ({ fields: {}, message: event }),
    })

    expectTypeOf<keyof typeof logging.logger>().toEqualTypeOf<'info'>()
    expect(Object.keys(logging.logger)).toEqual(['info'])
    expect(readOptions).not.toHaveBeenCalled()
    logging.abortLogging()
  })

  // Exercise graceful shutdown, explicit abortion and output failure separately and check isolation between instances.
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

    // Allow one instance to keep logging while another waits for graceful shutdown.
    firstDestination.emit('finish')
    await pending
    second.logger.info('second.after-first-finished')
    expect(secondPinoLogger.info).toHaveBeenCalledTimes(3)
    second.abortLogging()
    await Promise.all([first.shutdownLogging(), second.shutdownLogging()])
  })

  // Treat configuration lookup failure as initialization failure without retrying or stopping other loggers.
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

  // Make Pino throw synchronously and verify one serialization failure leaves the destination available.
  it(caseTitle(cases.serializationFailure), () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    pinoLogger.info.mockImplementationOnce(() => {
      throw new Error('Cannot serialize')
    })
    const { logger, abortLogging } = createLogging(createConfig('serialization'))
    expect(() => logger.info('invalid')).not.toThrow()
    logger.info('valid')
    expect(pinoLogger.info).toHaveBeenCalledTimes(2)
    expect(destination.destroy).not.toHaveBeenCalled()
    abortLogging()
  })

  // Fail destination creation and verify the failure neither propagates to the application nor triggers repeated initialization.
  it(caseTitle(cases.initializationFailure), async () => {
    mocks.destination.mockImplementation(() => {
      throw new Error('Cannot initialize')
    })
    const { logger, shutdownLogging } = createLogging(createConfig('initialization'))
    expect(() => logger.info('first')).not.toThrow()
    logger.info('second')
    await shutdownLogging()
    expect(mocks.destination).toHaveBeenCalledOnce()
  })

  // Exercise the retry limit, drain recovery and output failure, then check that the original destroy stops new writes.
  it(caseTitle(cases.retryAndOutputFailure), async () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const config = createConfig('retry')
    config.readOptions.mockReturnValue({
      level: 'info',
      base: { name: 'retry' },
      redactValues: [],
      maxBufferBytes: 1024,
      maxRetries: 3,
    })
    const { logger, shutdownLogging } = createLogging(config)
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
    expect(pinoLogger.info).toHaveBeenCalledOnce()
  })
})

describe('logging shutdown', () => {
  // Delay finish to verify shutdown stops accepting records while waiting for pending output.
  it(caseTitle(cases.shutdownFinish), async () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const { logger, shutdownLogging } = createLogging(createConfig('finish'))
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
    expect(pinoLogger.info).toHaveBeenCalledOnce()
    expect(destination.end).toHaveBeenCalledOnce()
  })

  // Fail destruction and verify shutdown settles without destroying the destination twice.
  it(caseTitle(cases.abortDestroyFailure), async () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const { logger, shutdownLogging, abortLogging } = createLogging(createConfig('abort'))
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

  // Make end throw and verify acceptance stops, the destination closes and the shutdown wait settles.
  it(caseTitle(cases.shutdownEndFailure), async () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const { logger, shutdownLogging } = createLogging(createConfig('end'))
    logger.info('before')
    destination.end.mockImplementation(() => {
      throw new Error('Cannot end')
    })
    await expect(shutdownLogging()).resolves.toBeUndefined()
    logger.info('after')
    expect(destination.destroy).toHaveBeenCalledOnce()
    expect(pinoLogger.info).toHaveBeenCalledOnce()
  })

  // Emit close in place of finish and verify destination closure releases the shutdown wait.
  it(caseTitle(cases.shutdownClose), async () => {
    const destination = new Destination()
    const pinoLogger = createPinoLogger()
    mocks.destination.mockReturnValue(destination)
    mocks.pino.mockReturnValue(pinoLogger)
    const { logger, shutdownLogging } = createLogging(createConfig('close'))
    logger.info('before')
    const pending = shutdownLogging()
    destination.emit('close')
    await pending
    logger.info('after')
    expect(pinoLogger.info).toHaveBeenCalledOnce()
  })

  // Abort before the first log and verify subsequent calls never create a destination.
  it(caseTitle(cases.abortBeforeInitialization), async () => {
    const { logger, abortLogging, shutdownLogging } = createLogging(
      createConfig('abort-before-initialization'),
    )
    abortLogging()
    abortLogging()
    logger.info('late')
    await shutdownLogging()
    expect(mocks.destination).not.toHaveBeenCalled()
  })

  // Close gracefully before the first log and verify later calls cannot initialize the logger.
  it(caseTitle(cases.shutdownBeforeInitialization), async () => {
    const { logger, shutdownLogging } = createLogging(
      createConfig('shutdown-before-initialization'),
    )
    await shutdownLogging()
    logger.info('late')
    expect(mocks.destination).not.toHaveBeenCalled()
  })
})
