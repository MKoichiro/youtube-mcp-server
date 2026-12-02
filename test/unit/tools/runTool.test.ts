import { setImmediate as nextTurn } from 'node:timers/promises'

import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import { failure, type Result, success } from '#src/result/index'
import { createToolRunner, type ToolHandler } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runToolSuite } from '#test/cases/unit/tools/runTool'

const cases = runToolSuite.cases

// Mock only the log destination and record calls through the real withLogContext implementation.
vi.mock('#src/logging/index', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#src/logging/index')>()
  return {
    ...actual,
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    withLogContext: vi.fn(actual.withLogContext),
  }
})

const toolName = 'example-tool'
const data = [{ videoId: 'abcdefghijk', title: 'Example' }]
const reason = 'private-cancellation-reason'
const unexpectedErrorText = 'An unexpected error occurred while processing the request. [9001]'
const unexpectedCause = new Error('Private handler details')
const stopped = new AppError('AUTH_REGISTRATION_CHANGED', {
  cause: new Error('Private registration details'),
})

/**
 * Handler returning an unexpected exception as a rejected promise.
 *
 * @returns A promise that always rejects.
 * @throws Rejects with the fixture's unexpected failure.
 */
const rejectingHandler: ToolHandler = () => Promise.reject(unexpectedCause)

/**
 * Handler throwing an unexpected exception synchronously before returning a promise.
 *
 * @returns Never returns normally.
 * @throws Throws the fixture's unexpected failure.
 */
const throwingHandler: ToolHandler = () => {
  throw unexpectedCause
}

/**
 * Give the test control over when the handler's result settles.
 *
 * @returns The pending result promise and its resolving function.
 */
const createDeferred = () => {
  let resolve!: (result: Result<unknown>) => void
  const promise = new Promise<Result<unknown>>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

/**
 * Handler that waits for cancellation and then rejects with a different error.
 *
 * @param requestSignal - Signal that triggers the simulated handler rejection.
 * @returns A promise pending until cancellation.
 * @throws Rejects with a private handler error when cancellation occurs.
 */
const waitUntilAborted: ToolHandler = (requestSignal) =>
  new Promise((_resolve, reject) => {
    requestSignal.addEventListener('abort', () => reject(new Error('private-handler-rejection')), {
      once: true,
    })
  })

/**
 * Check on the next turn that the promise remains pending after runnable microtasks finish.
 *
 * @param promises - Promises expected to remain unsettled.
 * @returns A promise resolving after checking every supplied promise.
 * @throws Rejects if any promise settles before the check.
 */
const expectPending = async (...promises: Promise<unknown>[]): Promise<void> => {
  const settlements = promises.map((promise) => {
    const settled = vi.fn()
    void promise.then(settled, settled)
    return settled
  })
  await nextTurn()
  for (const settled of settlements) {
    expect(settled).not.toHaveBeenCalled()
  }
}

/**
 * Log cancellation once at info level and omit the error and reason from log fields.
 *
 * @returns No value.
 * @throws Fails if the cancellation log count, level, or fields differ.
 */
const expectCancelled = (): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([['tool.started']])
  expect(vi.mocked(logger.info).mock.calls).toEqual([
    [
      'tool.completed',
      {
        outcome: 'cancelled',
        durationMs: expect.any(Number) as unknown,
      },
    ],
  ])
  expect(logger.warn).not.toHaveBeenCalled()
  expect(logger.error).not.toHaveBeenCalled()
}

/**
 * Checks that a serialization failure produces only the public error and one failed completion.
 *
 * @param result - The MCP response returned by the runner.
 * @returns The cause retained by the unexpected application error for inspection by the test.
 * @throws Fails if the response or recorded logs differ from the expected outcome.
 */
const expectSerializationFailure = (result: CallToolResult): unknown => {
  expect(result).toStrictEqual({
    isError: true,
    content: [{ type: 'text', text: unexpectedErrorText }],
  })
  expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
  expect(logger.error).toHaveBeenCalledExactlyOnceWith('tool.completed', {
    outcome: 'failure',
    durationMs: expect.any(Number) as unknown,
    error: expect.objectContaining({ name: 'UNEXPECTED_ERROR', code: 9001 }) as unknown,
  })
  expect(logger.info).not.toHaveBeenCalled()
  expect(logger.warn).not.toHaveBeenCalled()
  return vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause
}

beforeEach(() => {
  // Clear call records while retaining the withLogContext implementation.
  vi.clearAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('runTool', () => {
  // Return successful handler data as both structured content and JSON text.
  it(caseTitle(cases.successResult), async () => {
    const controller = new AbortController()
    const handler = vi.fn<ToolHandler<typeof data>>().mockResolvedValue(success(data))
    const { runTool } = createToolRunner()

    expectTypeOf(runTool<typeof data>)
      .parameter(2)
      .returns.toEqualTypeOf<Promise<Result<typeof data, typeof data>>>()
    const result = await runTool(toolName, controller.signal, handler)

    expect(result).toEqual({
      isError: false,
      structuredContent: data,
      content: [{ type: 'text', text: JSON.stringify(data) }],
    })
    expect(result.structuredContent).toBe(data)
    expect(handler).toHaveBeenCalledOnce()
    expect(handler.mock.calls[0]?.[0]).toBe(controller.signal)
    expect(withLogContext).toHaveBeenCalledExactlyOnceWith(toolName, expect.any(Function))
    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // Expose only the public code and explanation for a handler failure and log at its category's level.
  it(caseTitle(cases.failureResult), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    const failed: Result<unknown> = { ok: false, error }
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, new AbortController().signal, () =>
      Promise.resolve(failed),
    )

    expect(result).toStrictEqual({
      isError: true,
      content: [{ type: 'text', text: 'Failed to complete the YouTube API request. [3002]' }],
    })
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      error,
    })
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error).toBe(error)
    expect(logger.info).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.failureWithBody, {
      partial: {
        playlistId: 'PL_example',
        playlistUrl: 'https://www.youtube.com/playlist?list=PL_example',
        items: [
          { input: '01234567890', status: 'added', playlistItemId: 'item-A', error: null },
          { input: 'abcdefghijk', status: 'notExecuted', playlistItemId: null, error: null },
        ],
        stopReason: { code: stopped.code, message: stopped.message },
      },
      null: null,
      false: false,
      zero: 0,
      emptyString: '',
      emptyArray: [],
    }),
  )('$name', async ({ data: body }) => {
    const { runTool } = createToolRunner()
    const result = await runTool(toolName, new AbortController().signal, () =>
      Promise.resolve(failure(stopped, body)),
    )

    expect(result).toStrictEqual({
      isError: true,
      structuredContent: body,
      content: [{ type: 'text', text: JSON.stringify(body) }],
    })
    expect(result.structuredContent).toBe(body)
    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      error: stopped,
    })
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error).toBe(stopped)
    expect(logger.info).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // Pass the original unexpected exception to logging and withhold internal details from the response.
  it.each(
    caseRows(cases.unexpectedError, {
      rejection: rejectingHandler,
      synchronousThrow: throwingHandler,
    }),
  )('$name', async ({ data: handler }) => {
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, new AbortController().signal, handler)

    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: unexpectedErrorText }],
    })
    expect(logger.error).toHaveBeenCalledOnce()
    const fields = vi.mocked(logger.error).mock.calls[0]?.[1]
    expect(fields).toMatchObject({
      outcome: 'failure',
      error: { name: 'UNEXPECTED_ERROR', code: 9001 },
    })
    expect(fields?.error?.cause).toBe(unexpectedCause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // Require successful serialization for a successful response and report a serialization failure once.
  it(caseTitle(cases.jsonSerializationFailure), async () => {
    const cause = new Error('Private serialization details')
    const unserializable = {
      /**
       * Simulates a failure while serializing successful handler data.
       *
       * @returns Never returns normally.
       * @throws Throws the fixture's serialization error.
       */
      toJSON: () => {
        throw cause
      },
    }
    const { runTool } = createToolRunner()

    const result = await runTool(toolName, new AbortController().signal, () =>
      Promise.resolve(success(unserializable)),
    )

    expect(expectSerializationFailure(result)).toBe(cause)
  })

  it(caseTitle(cases.failureSerializationThrows), async () => {
    const cause = new Error('Private failure body details')
    const body = {
      /**
       * Fails while converting an operation's partial result to JSON.
       *
       * @returns Never returns normally.
       * @throws The fixture's serialization error.
       */
      toJSON: () => {
        throw cause
      },
    }
    const { runTool } = createToolRunner()
    const result = await runTool(toolName, new AbortController().signal, () =>
      Promise.resolve(failure(stopped, body)),
    )

    expect(expectSerializationFailure(result)).toBe(cause)
  })

  it.each(caseRows(cases.missingJsonText, { success: true, failure: false }))(
    '$name',
    async ({ data: ok }) => {
      const body = { toJSON: vi.fn<() => undefined>().mockReturnValue(undefined) }
      const { runTool } = createToolRunner()
      const result = await runTool(toolName, new AbortController().signal, () =>
        Promise.resolve(ok ? success(body) : failure(stopped, body)),
      )

      expect(expectSerializationFailure(result)).toBeInstanceOf(TypeError)
      expect(body.toJSON).toHaveBeenCalledOnce()
    },
  )

  it(caseTitle(cases.cancelledDuringSerialization), async () => {
    const controller = new AbortController()
    const body = {
      /**
       * Aborts the request while JSON serialization is in progress.
       *
       * @returns A serializable value so completion must recheck the signal.
       */
      toJSON: () => {
        controller.abort(reason)
        return 'discarded'
      },
    }
    const { runTool } = createToolRunner()

    await expect(
      runTool(toolName, controller.signal, () => Promise.resolve(failure(stopped, body))),
    ).rejects.toBe(reason)
    expectCancelled()
  })

  // Log start and completion once each and check that only the result and elapsed time are added.
  it(caseTitle(cases.timingAndLifecycle), async () => {
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(125)
    const { runTool } = createToolRunner()

    await runTool(toolName, new AbortController().signal, () => Promise.resolve(success(data)))

    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: 25,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // If already canceled, skip both the handler and logging.
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    controller.abort(reason)
    const handler = vi.fn<ToolHandler>()
    const { runTool } = createToolRunner()

    await expect(runTool(toolName, controller.signal, handler)).rejects.toBe(reason)

    expect(handler).not.toHaveBeenCalled()
    expect(withLogContext).not.toHaveBeenCalled()
    for (const method of Object.values(logger)) {
      expect(method).not.toHaveBeenCalled()
    }
  })

  // Give cancellation during a pending handler precedence over a handler exception.
  it(caseTitle(cases.pendingHandler), async () => {
    const controller = new AbortController()
    const { runTool } = createToolRunner()
    const pending = runTool(toolName, controller.signal, waitUntilAborted)
    const rejected = expect(pending).rejects.toBe(reason)

    controller.abort(reason)

    await rejected
    expectCancelled()
  })

  // Discard the handler result and propagate cancellation observed after completion.
  it(caseTitle(cases.completedHandler), async () => {
    const controller = new AbortController()
    const { runTool } = createToolRunner()

    await expect(
      runTool(toolName, controller.signal, () => {
        controller.abort(reason)
        return Promise.resolve(success(data))
      }),
    ).rejects.toBe(reason)

    expectCancelled()
  })

  // Await all active calls, whether they ultimately succeed or are canceled.
  it(caseTitle(cases.waitForRunningCalls), async () => {
    const { runTool, waitForTools } = createToolRunner()
    const succeeding = createDeferred()
    const controller = new AbortController()
    const succeeded = runTool(toolName, new AbortController().signal, () => succeeding.promise)
    const cancelled = runTool(toolName, controller.signal, waitUntilAborted)
    const rejected = expect(cancelled).rejects.toBe(reason)

    const waiting = waitForTools()
    await expectPending(waiting)

    succeeding.resolve(success(data))
    await expect(succeeded).resolves.toMatchObject({ isError: false })
    await expectPending(waiting)

    controller.abort(reason)
    await rejected
    await expect(waiting).resolves.toBeUndefined()
  })

  // Wait only for calls active on this runner when the wait began.
  it(caseTitle(cases.waitScope), async () => {
    const runner = createToolRunner()
    const otherRunner = createToolRunner()
    const first = createDeferred()
    const later = createDeferred()
    const other = createDeferred()
    const signal = new AbortController().signal

    const firstCall = runner.runTool(toolName, signal, () => first.promise)
    const otherCall = otherRunner.runTool(toolName, signal, () => other.promise)
    const waiting = runner.waitForTools()
    const laterCall = runner.runTool(toolName, signal, () => later.promise)

    first.resolve(success(data))
    await expect(waiting).resolves.toBeUndefined()
    await expect(firstCall).resolves.toMatchObject({ isError: false })
    await expectPending(laterCall, otherCall)

    // Finish the remaining call to settle all promises created by the test.
    later.resolve(success(data))
    other.resolve(success(data))
    await Promise.all([laterCall, otherCall])
  })
})
