import { EventEmitter } from 'node:events'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { caseTitle } from '#test/cases/helpers'
import { loggerSuite } from '#test/cases/unit/logging/logger'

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

vi.mock('pino', () => ({
  default: Object.assign(mocks.pino, { destination: mocks.destination }),
}))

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
  // Pass extra fields and verify only permitted diagnostics are logged while preserving the original cause.
  it(caseTitle(cases.selectedFields), async () => {
    const { logger } = await import('#src/logging/index')
    const { AppError } = await import('#src/errors/index')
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

  // Check that the explicit log level takes precedence over an AppError's recommended level.
  it(caseTitle(cases.explicitLevel), async () => {
    const { logger } = await import('#src/logging/index')
    const { AppError } = await import('#src/errors/index')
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

  // Use an event containing variables and an empty message to distinguish identifiers from display text.
  it(caseTitle(cases.eventFallback), async () => {
    const { logger } = await import('#src/logging/index')
    logger.info('Processed {count} items.', { params: { count: 2 } })
    expect(mocks.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'Processed {count} items.', variables: { count: 2 } }),
      'Processed 2 items.',
    )
    logger.info('nonempty.event', { message: '' })
    expect(mocks.info.mock.calls[1]?.[1]).toBe('')
  })

  // Verify that source and stack point to the call inside the test for ordinary logs too.
  it(caseTitle(cases.normalCallsite), async () => {
    const { logger } = await import('#src/logging/index')
    logger.info('normal.record')
    const record = mocks.info.mock.calls[0]?.[0] as Record<string, unknown>
    expect(record.source).toMatchObject({
      file: expect.stringContaining('test/unit/logging/logger.test.ts') as unknown,
      line: expect.any(Number) as unknown,
      column: expect.any(Number) as unknown,
    })
    expect(record.stack).toEqual(expect.stringContaining('test/unit/logging/logger.test.ts'))
  })

  // Use a disabled level and check that getters and stack capture are skipped.
  it(caseTitle(cases.disabledLevel), async () => {
    const { logger } = await import('#src/logging/index')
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

  // Interleave two asynchronous operations and check that request IDs and tool names retain their own context.
  it(caseTitle(cases.interleavedContext), async () => {
    const { logger, withLogContext } = await import('#src/logging/index')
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

  // Throw inside the nested scope and verify the outer context is restored and cleared when it ends.
  it(caseTitle(cases.nestedContext), async () => {
    const { logger, withLogContext } = await import('#src/logging/index')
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

  // Return a rejected promise and verify the wrapper preserves its identity and rejection reason.
  it(caseTitle(cases.callbackPromise), async () => {
    const { withLogContext } = await import('#src/logging/index')
    const reason = new Error('callback rejected')
    const promise = Promise.reject(reason)
    const returned = withLogContext('tool', () => promise)
    expect(returned).toBe(promise)
    await expect(returned).rejects.toBe(reason)
    expect(mocks.destination).not.toHaveBeenCalled()
  })

  // Make a message variable getter throw and verify later records still succeed.
  it(caseTitle(cases.parameterReadFailure), async () => {
    const { logger } = await import('#src/logging/index')
    const params = Object.defineProperty({}, 'value', {
      /**
       * Makes parameter access fail during log formatting.
       *
       * @returns Never returns.
       * @throws An Error indicating that the parameter cannot be read.
       */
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

  // Initialize on first use, read the environment then and retain the resulting settings.
  it(caseTitle(cases.lazyConfiguration), async () => {
    vi.stubEnv('LOG_LEVEL', 'warn')
    const { logger } = await import('#src/logging/index')
    expect(mocks.pino).not.toHaveBeenCalled()
    expect(mocks.destination).not.toHaveBeenCalled()

    vi.stubEnv('LOG_LEVEL', ' debug ')
    logger.info('first')
    vi.stubEnv('LOG_LEVEL', 'error')
    logger.info('second')

    expect(mocks.pino).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ level: 'debug' }),
      destination,
    )
    expect(mocks.destination).toHaveBeenCalledOnce()
  })
})
